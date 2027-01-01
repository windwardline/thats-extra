import { z } from "zod";
import { asCompany, isId } from "@/lib/db/scope";
import type { Db, Tx } from "@/lib/db/types";
import {
  extrasOfCompany,
  extrasOfJob,
  findExtra,
  insertExtra,
  lockExtra,
  makeConfirmation,
  notesSchema,
  reasonSchema,
  requestSchema,
  revokeLinks,
  type Extra,
  type ExtraInput,
  type NotesInput,
  type RequestInput,
} from "@/lib/extras/extras";
import { dayIn, type Work } from "@/lib/extras/next-step";
import { fingerprint, newToken } from "@/lib/extras/links";
import { MONEY } from "@/lib/office/billing";
import { addEvent, type EventKind } from "@/lib/office/events";
import { officeWrite, ok, refuse, type OfficeActor, type Refusal, type Result } from "@/lib/office/result";

export type HistoryLine = {
  id: string;
  kind: EventKind;
  who: string;
  whoKind: "owner" | "office" | "crew" | "gc";
  at: Date;
  detail: Record<string, unknown>;
};
/** What was kept with an answer. */
export type AnswerRecord = {
  version: number;
  answer: "confirmed" | "disputed";
  name: string;
  at: Date;
  reason: string | null;
  ip: string;
  browser: string;
};

/** An extra with its job and its money, as the office's lists show it. */
export type OfficeExtra = Extra &
  Work & { job: string };

/** The extras of one job, or of every job the company has. */
export async function listExtras(db: Db, actor: OfficeActor, jobId?: string): Promise<OfficeExtra[]> {
  if (jobId !== undefined && !isId(jobId)) return [];
  return asCompany(db, actor.companyId, async (tx) => {
    const extras = jobId ? await extrasOfJob(tx, actor.companyId, jobId) : await extrasOfCompany(tx, actor.companyId);
    const about = await tx.query<Omit<OfficeExtra, keyof Extra> & { id: string }>(
      `${MONEY}
       select e.id, j.name as job, j.time_zone as "timeZone", j.notice_days as "noticeDays",
              o.amount_cents::float8 as priced, m.billing,
              m.submitted::float8 as submitted, m.approved::float8 as approved, m.paid::float8 as paid
         from extras e
         join jobs j on j.company_id = e.company_id and j.id = e.job_id
         left join change_orders o on o.company_id = e.company_id and o.extra_id = e.id
         left join money m on m.id = e.id
        where e.company_id = $1`,
      [actor.companyId],
    );
    const byId = new Map(about.map((row) => [row.id, row]));
    return extras.map((extra) => ({ ...extra, ...byId.get(extra.id)! }));
  });
}

export function getExtra(
  db: Db,
  actor: OfficeActor,
  id: string,
): Promise<{ extra: Extra; history: HistoryLine[]; answers: AnswerRecord[] } | null> {
  return asCompany(db, actor.companyId, async (tx) => {
    const extra = await findExtra(tx, actor.companyId, id);
    if (!extra) return null;
    const history = await tx.query<HistoryLine>(
      `select id::text, kind, actor_label as who, actor_kind as "whoKind", at, detail
         from events where company_id = $1 and extra_id = $2 order by events.id`,
      [actor.companyId, id],
    );
    const answers = await tx.query<AnswerRecord>(
      `select version, answer, answered_name as name, answered_at as at, reason, ip, browser
         from confirmations where company_id = $1 and extra_id = $2 and answer is not null order by answered_at desc`,
      [actor.companyId, id],
    );
    return { extra, history, answers };
  });
}

export function logExtra(db: Db, actor: OfficeActor, jobId: string, id: string, input: ExtraInput): Promise<Result<Extra>> {
  return officeWrite(db, actor, (tx) => insertExtra(tx, actor, jobId, id, input));
}

/** Whether the link there is now is the one the page showed. Another would be stopped unseen. */
const sameLink = (now: Date | null, seen: Date | null): boolean => now?.getTime() === seen?.getTime();

export function sendExtra(
  db: Db,
  actor: OfficeActor,
  id: string,
  /** When the link the page showed was made, or null. */
  seen: Date | null,
  now: Date,
): Promise<Result<{ token: string; extra: Extra }>> {
  return officeWrite(db, actor, async (tx) => {
    const extra = await lockExtra(tx, actor.companyId, id);
    if (extra?.status === "waiting" && !sameLink(extra.linkMadeAt, seen)) return refuse("changed");
    return makeConfirmation(tx, actor, id, now);
  });
}

/** Changes one extra that is not void, holding it until the change is saved. */
function change(
  db: Db,
  actor: OfficeActor,
  id: string,
  kind: EventKind,
  fn: (tx: Tx, extra: Extra) => Promise<Record<string, unknown> | Refusal | null>,
): Promise<Result<Extra>> {
  return officeWrite(db, actor, async (tx) => {
    const extra = await lockExtra(tx, actor.companyId, id);
    if (!extra) return refuse("not_found");
    if (extra.status === "void") return refuse("void");
    const detail = await fn(tx, extra);
    if (typeof detail === "string") return refuse(detail);
    if (detail) await addEvent(tx, actor, { companyId: actor.companyId, jobId: extra.jobId, extraId: id, kind, detail });
    return ok((await findExtra(tx, actor.companyId, id))!);
  });
}

/**
 * Corrects the request as a new version. It has to be confirmed again, and the
 * history keeps the old wording beside any answer to it.
 */
export async function reviseExtra(
  db: Db,
  actor: OfficeActor,
  id: string,
  /** The version the office was looking at. */
  seen: number,
  input: RequestInput,
): Promise<Result<Extra>> {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) return refuse("invalid");
  const next = parsed.data;
  return change(db, actor, id, "extra_revised", async (tx, before) => {
    const { request, askedBy, location } = before;
    if (request === next.request && askedBy === next.askedBy && location === next.location) return null;
    if (before.version !== seen) return "changed";
    await revokeLinks(tx, actor.companyId, id);
    await tx.query(
      `update extras set request = $3, asked_by = $4, location = $5, version = version + 1, status = 'not_sent',
              corrected_at = clock_timestamp()
        where company_id = $1 and id = $2`,
      [actor.companyId, id, next.request, next.askedBy, next.location],
    );
    return { version: before.version + 1, from: { request, askedBy, location } };
  });
}

/** Job notes are the company's own, so changing them needs no new answer. */
export async function saveNotes(
  db: Db,
  actor: OfficeActor,
  id: string,
  /** The notes the form was opened with. */
  seen: NotesInput,
  input: NotesInput,
): Promise<Result<Extra>> {
  const parsed = notesSchema.safeParse(input);
  const from = notesSchema.safeParse(seen);
  if (!parsed.success || !from.success) return refuse("invalid");
  const { labor, material, started } = parsed.data;
  return change(db, actor, id, "notes_changed", async (tx, before) => {
    if (before.labor === labor && before.material === material && before.started === started) return null;
    const { labor: l, material: m, started: s } = from.data;
    if (before.labor !== l || before.material !== m || before.started !== s) return "changed";
    await tx.query("update extras set labor = $3, material = $4, started = $5 where company_id = $1 and id = $2", [
      actor.companyId,
      id,
      labor,
      material,
      started,
    ]);
    return { from: { labor: before.labor, material: before.material, started: before.started } };
  });
}

/** It can't be undone, so it is refused when the extra was corrected, sent or answered after the page was opened. */
export async function voidExtra(
  db: Db,
  actor: OfficeActor,
  id: string,
  seen: Pick<Extra, "version" | "status">,
  why: string,
): Promise<Result<Extra>> {
  const reason = reasonSchema.safeParse(why);
  if (!reason.success) return refuse("invalid");
  return change(db, actor, id, "extra_voided", async (tx, before) => {
    if (before.version !== seen.version || before.status !== seen.status) return "changed";
    await revokeLinks(tx, actor.companyId, id);
    await tx.query("update extras set status = 'void', void_reason = $3 where company_id = $1 and id = $2", [
      actor.companyId,
      id,
      reason.data,
    ]);
    return { reason: reason.data };
  });
}

/** Records the day written notice went to the GC, up to today on the job, or takes it back with null. */
export function markNotice(
  db: Db,
  actor: OfficeActor,
  id: string,
  /** The day the page showed, or null. */
  seen: string | null,
  day: string | null,
  now: Date,
): Promise<Result<Extra>> {
  return change(db, actor, id, day ? "notice_sent" : "notice_cleared", async (tx, before) => {
    if (day !== null && !z.iso.date().safeParse(day).success) return "invalid";
    if (before.noticeSentOn === day) return null;
    if (before.noticeSentOn !== seen) return "changed";
    const [job] = await tx.query<{ timeZone: string }>(
      `select time_zone as "timeZone" from jobs where company_id = $1 and id = $2`,
      [actor.companyId, before.jobId],
    );
    if (day && day > dayIn(now, job.timeZone)) return "invalid";
    await tx.query("update extras set notice_sent_on = $3 where company_id = $1 and id = $2", [actor.companyId, id, day]);
    return { ...(day ? { on: day } : {}), ...(before.noticeSentOn ? { was: before.noticeSentOn } : {}) };
  });
}

/** When the job's crew link was made, or null when it has none. */
export async function crewLinkSince(db: Db, actor: OfficeActor, jobId: string): Promise<Date | null> {
  if (!isId(jobId)) return null;
  const [link] = await asCompany(db, actor.companyId, (tx) =>
    tx.query<{ at: Date }>(
      "select created_at as at from crew_links where company_id = $1 and job_id = $2 and revoked_at is null",
      [actor.companyId, jobId],
    ),
  );
  return link?.at ?? null;
}

/** Makes the job's crew link and stops the one before it. */
export function makeCrewLink(
  db: Db,
  actor: OfficeActor,
  jobId: string,
  /** When the link the page showed was made, or null. */
  seen: Date | null,
): Promise<Result<{ token: string }>> {
  return officeWrite(db, actor, async (tx) => {
    if (!isId(jobId)) return refuse("not_found");
    const [job] = await tx.query<{ closed: boolean }>(
      "select closed_at is not null as closed from jobs where company_id = $1 and id = $2 for update",
      [actor.companyId, jobId],
    );
    if (!job) return refuse("not_found");
    if (job.closed) return refuse("closed");
    const [link] = await tx.query<{ at: Date }>(
      "select created_at as at from crew_links where company_id = $1 and job_id = $2 and revoked_at is null",
      [actor.companyId, jobId],
    );
    if (link && !sameLink(link.at, seen)) return refuse("changed");
    await tx.query(
      "update crew_links set revoked_at = clock_timestamp() where company_id = $1 and job_id = $2 and revoked_at is null",
      [actor.companyId, jobId],
    );
    const token = newToken();
    await tx.query("insert into crew_links (company_id, job_id, token_hash) values ($1, $2, $3)", [
      actor.companyId,
      jobId,
      fingerprint(token),
    ]);
    await addEvent(tx, actor, { companyId: actor.companyId, jobId, kind: "crew_link_made" });
    return ok({ token });
  });
}
