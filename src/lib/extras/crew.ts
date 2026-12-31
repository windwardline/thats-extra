import { asCompany, asLink } from "@/lib/db/scope";
import type { Db, Tx } from "@/lib/db/types";
import { extrasOfJob, findExtra, insertExtra, makeConfirmation, type Extra, type ExtraInput } from "@/lib/extras/extras";
import { fingerprint, isToken } from "@/lib/extras/links";
import { nameSchema } from "@/lib/office/names";
import { refuse, type CrewActor, type Result } from "@/lib/office/result";

export type CrewJob = { id: string; name: string; companyName: string; timeZone: string; open: boolean };

/**
 * Who a crew link belongs to. Null for one that never existed or was replaced:
 * the two look the same, so a link tells a stranger nothing.
 */
async function holder(db: Db, token: string): Promise<{ companyId: string; hash: string } | null> {
  if (!isToken(token)) return null;
  const hash = fingerprint(token);
  const [link] = await asLink(db, hash, (tx) =>
    tx.query<{ companyId: string }>(`select company_id as "companyId" from crew_links where token_hash = $1 and revoked_at is null`, [hash]),
  );
  return link ? { companyId: link.companyId, hash } : null;
}

const jobOf = async (tx: Tx, companyId: string, hash: string): Promise<CrewJob | undefined> =>
  (
    await tx.query<CrewJob>(
      `select j.id, j.name, c.name as "companyName", j.time_zone as "timeZone",
              j.closed_at is null and c.suspended_at is null as open
         from crew_links l
         join jobs j on j.company_id = l.company_id and j.id = l.job_id
         join companies c on c.id = l.company_id
        where l.company_id = $1 and l.token_hash = $2 and l.revoked_at is null`,
      [companyId, hash],
    )
  )[0];

/** Whether a crew link still works. */
export const isCrewLink = async (db: Db, token: string) => (await holder(db, token)) !== null;

/** The job behind a crew link, and its extras. */
export async function crewView(db: Db, token: string): Promise<{ job: CrewJob; extras: Extra[] } | null> {
  const link = await holder(db, token);
  if (!link) return null;
  return asCompany(db, link.companyId, async (tx) => {
    const job = await jobOf(tx, link.companyId, link.hash);
    return job ? { job, extras: job.open ? await extrasOfJob(tx, link.companyId, job.id) : [] } : null;
  });
}

type Sent = { token: string; extra: Extra; job: CrewJob };

/** Every change made from a crew link. The link and job are checked again here. */
async function crewWrite(
  db: Db,
  token: string,
  name: string,
  fn: (tx: Tx, actor: CrewActor, job: CrewJob) => Promise<Result<{ token: string; extra: Extra }>>,
): Promise<Result<Sent>> {
  const link = await holder(db, token);
  const who = nameSchema.safeParse(name);
  if (!link) return refuse("not_found");
  if (!who.success) return refuse("invalid");
  return asCompany(db, link.companyId, async (tx) => {
    const job = await jobOf(tx, link.companyId, link.hash);
    if (!job) return refuse("not_found");
    if (!job.open) return refuse("closed");
    const done = await fn(tx, { kind: "crew", name: who.data, companyId: link.companyId }, job);
    return done.ok ? { ok: true, value: { ...done.value, job } } : done;
  });
}

/** Saves the extra and makes its confirmation link, both or neither. */
export function logFromCrew(db: Db, token: string, id: string, input: ExtraInput, now: Date): Promise<Result<Sent>> {
  return crewWrite(db, token, input.loggedBy, async (tx, actor, job) => {
    const added = await insertExtra(tx, actor, job.id, id, input);
    return added.ok ? makeConfirmation(tx, actor, id, now) : added;
  });
}

export function resendFromCrew(db: Db, token: string, extraId: string, name: string, now: Date): Promise<Result<Sent>> {
  return crewWrite(db, token, name, async (tx, actor, job) => {
    // A crew link reaches one job, so the company check alone is not enough.
    const extra = await findExtra(tx, actor.companyId, extraId);
    return extra?.jobId === job.id ? makeConfirmation(tx, actor, extraId, now) : refuse("not_found");
  });
}
