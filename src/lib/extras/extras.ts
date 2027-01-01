import { z } from "zod";
import { isId } from "@/lib/db/scope";
import type { Tx } from "@/lib/db/types";
import { LIMITS, LINK_DAYS, STATEMENT, type Extra, type ExtraInput, type Shown } from "@/lib/extras/extras-shared";
import { fingerprint, newToken } from "@/lib/extras/links";
import { addEvent } from "@/lib/office/events";
import { nameSchema } from "@/lib/office/names";
import { ok, refuse, type CrewActor, type OfficeActor, type Result } from "@/lib/office/result";

/** Text of more than one line, with control characters taken out. */
const prose = (max: number, min = 0) =>
  z
    .string()
    .transform((s) => s.replace(/\r\n?/g, "\n").replace(/[^\P{Cc}\n]/gu, " ").trim())
    .pipe(z.string().min(min).max(max));
const line = (max: number) =>
  z.string().transform((s) => s.replace(/[\s\p{Cc}]+/gu, " ").trim()).pipe(z.string().max(max));

export const requestSchema = z.object({
  request: prose(LIMITS.request, 1),
  askedBy: nameSchema,
  location: line(LIMITS.location),
});
export const notesSchema = z.object({
  labor: prose(LIMITS.labor),
  material: prose(LIMITS.material),
  started: z.boolean(),
});
export const extraSchema = requestSchema.extend(notesSchema.shape).extend({ loggedBy: nameSchema });
export const reasonSchema = prose(LIMITS.reason, 1);

export * from "@/lib/extras/extras-shared";

const EXTRA = `select e.id, e.job_id as "jobId", e.number, e.version, e.status, e.request, e.asked_by as "askedBy",
         e.location, e.logged_by as "loggedBy", e.labor, e.material, e.started, e.created_at as "createdAt",
         e.void_reason as "voidReason", e.corrected_at as "correctedAt", c.created_at as "linkMadeAt", c.expires_at as "linkExpiresAt",
         c.opened_at as "openedAt", c.answered_at as "answeredAt", c.answered_name as "answeredName", c.answer, c.reason,
         e.notice_sent_on::text as "noticeSentOn"
    from extras e
    left join lateral (
      select * from confirmations c
       where c.company_id = e.company_id and c.extra_id = e.id and c.version = e.version
       order by c.created_at desc limit 1
    ) c on true
   where e.company_id = $1`;

// What someone has to act on comes first, then the newest.
const ORDER = `order by case e.status when 'disputed' then 0 when 'not_sent' then 1 when 'waiting' then 2
                         when 'confirmed' then 3 else 4 end,
                        case when e.status = 'waiting' then e.created_at end, e.number desc`;

export const extrasOfJob = (tx: Tx, companyId: string, jobId: string) =>
  tx.query<Extra>(`${EXTRA} and e.job_id = $2 ${ORDER}`, [companyId, jobId]);

export const extrasOfCompany = (tx: Tx, companyId: string) => tx.query<Extra>(`${EXTRA} ${ORDER}`, [companyId]);

export const findExtra = async (tx: Tx, companyId: string, id: string): Promise<Extra | undefined> =>
  isId(id) ? (await tx.query<Extra>(`${EXTRA} and e.id = $2`, [companyId, id]))[0] : undefined;

/** Holds the extra until the transaction ends. Always locked before its links. */
export async function lockExtra(tx: Tx, companyId: string, id: string): Promise<Extra | undefined> {
  if (!isId(id)) return undefined;
  await tx.query("select 1 from extras where company_id = $1 and id = $2 for update", [companyId, id]);
  return findExtra(tx, companyId, id);
}

type Author = OfficeActor | CrewActor;

/**
 * Adds an extra to an open job. The caller makes the id, so a double tap or a
 * retry after a lost answer adds one extra, not two.
 */
export async function insertExtra(
  tx: Tx,
  author: Author,
  jobId: string,
  id: string,
  input: ExtraInput,
): Promise<Result<Extra>> {
  const parsed = extraSchema.safeParse(input);
  if (!parsed.success || !isId(id) || !isId(jobId)) return refuse("invalid");
  // Locking the job makes two extras logged at once take different numbers. "No
  // key" lets a change to another extra record its history meanwhile, so the
  // two cannot wait on each other.
  const [job] = await tx.query<{ closed: boolean }>(
    "select closed_at is not null as closed from jobs where company_id = $1 and id = $2 for no key update",
    [author.companyId, jobId],
  );
  if (!job) return refuse("not_found");
  const same = await findExtra(tx, author.companyId, id);
  const e = parsed.data;
  if (same) {
    const keys = Object.keys(e) as (keyof typeof e)[];
    const matches = same.jobId === jobId && keys.every((key) => same[key] === e[key]);
    return matches ? ok(same) : refuse("already_added");
  }
  if (job.closed) return refuse("closed");
  const added = await tx.query(
    `insert into extras (id, company_id, job_id, number, request, asked_by, location, logged_by, labor, material, started)
     select $1, $2, $3, coalesce(max(number), 0) + 1, $4, $5, $6, $7, $8, $9, $10
       from extras where company_id = $2 and job_id = $3
     on conflict (id) do nothing returning id`,
    [id, author.companyId, jobId, e.request, e.askedBy, e.location, e.loggedBy, e.labor, e.material, e.started],
  );
  // Another company's id also conflicts, and is not found here.
  if (!added.length) return refuse("not_found");
  const extra = (await findExtra(tx, author.companyId, id))!;
  await addEvent(tx, author, {
    companyId: author.companyId,
    jobId,
    extraId: id,
    kind: "extra_logged",
    detail: { request: e.request, askedBy: e.askedBy, location: e.location, loggedBy: e.loggedBy },
  });
  return ok(extra);
}

/** Stops the old link, and returns a new one. The link itself is not kept. */
export async function makeConfirmation(
  tx: Tx,
  author: Author,
  extraId: string,
  now: Date,
): Promise<Result<{ token: string; extra: Extra }>> {
  const extra = await lockExtra(tx, author.companyId, extraId);
  if (!extra) return refuse("not_found");
  if (extra.status === "void") return refuse("void");
  if (extra.answeredAt) return refuse("answered");
  const [about] = await tx.query<{ company: string; job: string; timeZone: string }>(
    `select c.name as company, j.name as job, j.time_zone as "timeZone"
       from jobs j join companies c on c.id = j.company_id where j.company_id = $1 and j.id = $2`,
    [author.companyId, extra.jobId],
  );
  const shown: Shown = {
    ...about,
    request: extra.request,
    askedBy: extra.askedBy,
    location: extra.location,
    number: extra.number,
    loggedBy: extra.loggedBy,
    loggedAt: extra.createdAt.toISOString(),
    correctedAt: extra.correctedAt?.toISOString() ?? null,
    started: extra.started,
    statement: STATEMENT,
  };
  await revokeLinks(tx, author.companyId, extraId);
  const token = newToken();
  await tx.query(
    `insert into confirmations (company_id, extra_id, version, token_hash, shown, expires_at)
     values ($1, $2, $3, $4, $5, $6)`,
    [
      author.companyId,
      extraId,
      extra.version,
      fingerprint(token),
      JSON.stringify(shown),
      new Date(now.getTime() + LINK_DAYS * 24 * 60 * 60 * 1_000),
    ],
  );
  await tx.query("update extras set status = 'waiting' where company_id = $1 and id = $2", [author.companyId, extraId]);
  await addEvent(tx, author, {
    companyId: author.companyId,
    jobId: extra.jobId,
    extraId,
    kind: "link_created",
    detail: { version: extra.version },
  });
  return ok({ token, extra: (await findExtra(tx, author.companyId, extraId))! });
}

export const revokeLinks = (tx: Tx, companyId: string, extraId: string) =>
  tx.query(
    "update confirmations set revoked_at = clock_timestamp() where company_id = $1 and extra_id = $2 and revoked_at is null",
    [companyId, extraId],
  );
