import { z } from "zod";
import { asCompany, isId } from "@/lib/db/scope";
import type { Db, Tx } from "@/lib/db/types";
import { addEvent } from "@/lib/office/events";
import { nameSchema } from "@/lib/office/names";
import type { HistoryLine } from "@/lib/office/extras";
import { officeWrite, ok, refuse, type OfficeActor, type Result } from "@/lib/office/result";

export type Trade = "electrical" | "hvac";
export type JobInput = { name: string; gcId: string; trade: Trade; timeZone: string; noticeDays: number | null };
export type Job = JobInput & { id: string; gcName: string; closed: boolean };

const jobSchema = z.object({
  name: nameSchema,
  gcId: z.uuid(),
  trade: z.enum(["electrical", "hvac"]),
  timeZone: z.string().max(64).refine(isTimeZone),
  /** Days the contract allows for written notice. */
  noticeDays: z.int().min(1).max(120).nullable(),
});

/** A named zone, not an offset: an offset is wrong for half the year. */
function isTimeZone(value: string): boolean {
  if (!/^[A-Za-z]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const FIELDS = ["name", "gcId", "trade", "timeZone", "noticeDays"] as const;
const sameJob = (a: JobInput, b: JobInput): boolean => FIELDS.every((field) => a[field] === b[field]);

const JOB = `select j.id, j.name, j.gc_id as "gcId", j.trade, j.time_zone as "timeZone", j.notice_days as "noticeDays",
                    g.name as "gcName", j.closed_at is not null as closed
               from jobs j join gcs g on g.company_id = j.company_id and g.id = j.gc_id
              where j.company_id = $1`;

const findJob = async (tx: Tx, actor: OfficeActor, id: string): Promise<Job | undefined> =>
  (await tx.query<Job>(`${JOB} and j.id = $2`, [actor.companyId, id]))[0];

const hasGc = async (tx: Tx, actor: OfficeActor, id: string): Promise<boolean> =>
  (await tx.query("select 1 from gcs where company_id = $1 and id = $2", [actor.companyId, id])).length > 0;

export function listJobs(db: Db, actor: OfficeActor): Promise<Job[]> {
  return asCompany(db, actor.companyId, (tx) =>
    tx.query<Job>(`${JOB} order by j.closed_at is not null, j.created_at desc, j.id`, [actor.companyId]),
  );
}

export async function getJob(db: Db, actor: OfficeActor, id: string): Promise<Job | null> {
  if (!isId(id)) return null;
  return asCompany(db, actor.companyId, async (tx) => (await findJob(tx, actor, id)) ?? null);
}

/** What was done to the job itself. Each extra keeps its own history. */
export async function listJobHistory(db: Db, actor: OfficeActor, id: string): Promise<HistoryLine[]> {
  if (!isId(id)) return [];
  return asCompany(db, actor.companyId, (tx) =>
    tx.query<HistoryLine>(
      `select id::text, kind, actor_label as who, actor_kind as "whoKind", at, detail
         from events where company_id = $1 and job_id = $2 and extra_id is null order by events.id`,
      [actor.companyId, id],
    ),
  );
}

/**
 * The caller makes the id, so a double tap or a retry adds one job. A retry
 * with other details is refused, not reported as saved.
 */
export function addJob(db: Db, actor: OfficeActor, id: string, input: JobInput): Promise<Result<Job>> {
  return officeWrite(db, actor, async (tx) => {
    const parsed = jobSchema.safeParse(input);
    if (!parsed.success || !isId(id)) return refuse("invalid");
    const { name, gcId, trade, timeZone, noticeDays } = parsed.data;
    if (!(await hasGc(tx, actor, gcId))) return refuse("not_found");
    const added = await tx.query(
      `insert into jobs (id, company_id, gc_id, name, trade, time_zone, notice_days) values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (id) do nothing returning id`,
      [id, actor.companyId, gcId, name, trade, timeZone, noticeDays],
    );
    // Another company's id also conflicts, and is not found here.
    const job = await findJob(tx, actor, id);
    if (!job) return refuse("not_found");
    if (added.length) {
      await addEvent(tx, actor, { companyId: actor.companyId, jobId: id, kind: "job_added", detail: { name } });
    } else if (!sameJob(job, parsed.data)) {
      return refuse("already_added");
    }
    return ok(job);
  });
}

/** Refuses a save from a page that missed someone else's. A repeat of the last save is fine. */
export function updateJob(
  db: Db,
  actor: OfficeActor,
  id: string,
  /** The details the form was opened with. */
  seen: JobInput,
  input: JobInput,
): Promise<Result<Job>> {
  return officeWrite(db, actor, async (tx) => {
    const parsed = jobSchema.safeParse(input);
    const from = jobSchema.safeParse(seen);
    if (!parsed.success || !from.success) return refuse("invalid");
    const before = await lockJob(tx, actor, id);
    if (!before || !(await hasGc(tx, actor, parsed.data.gcId))) return refuse("not_found");
    if (sameJob(before, parsed.data)) return ok(before);
    if (!sameJob(before, from.data)) return refuse("changed");
    await tx.query(
      "update jobs set name = $3, gc_id = $4, trade = $5, time_zone = $6, notice_days = $7 where company_id = $1 and id = $2",
      [actor.companyId, id, parsed.data.name, parsed.data.gcId, parsed.data.trade, parsed.data.timeZone, parsed.data.noticeDays],
    );
    const after = (await findJob(tx, actor, id))!;
    const detail: Record<string, { from: string | number | null; to: string | number | null }> = {};
    for (const field of ["name", "gcName", "trade", "timeZone", "noticeDays"] as const) {
      if (before[field] !== after[field]) detail[field] = { from: before[field], to: after[field] };
    }
    await addEvent(tx, actor, { companyId: actor.companyId, jobId: id, kind: "job_changed", detail });
    return ok(after);
  });
}

export function setJobClosed(db: Db, actor: OfficeActor, id: string, closed: boolean): Promise<Result<Job>> {
  return officeWrite(db, actor, async (tx) => {
    const job = await lockJob(tx, actor, id);
    if (!job) return refuse("not_found");
    if (job.closed !== closed) {
      await tx.query("update jobs set closed_at = case when $3 then now() end where company_id = $1 and id = $2", [
        actor.companyId,
        id,
        closed,
      ]);
      await addEvent(tx, actor, {
        companyId: actor.companyId,
        jobId: id,
        kind: closed ? "job_closed" : "job_reopened",
      });
    }
    return ok({ ...job, closed });
  });
}

/** Holds the job until the transaction ends, so its history stays in order. */
async function lockJob(tx: Tx, actor: OfficeActor, id: string): Promise<Job | undefined> {
  if (!isId(id)) return undefined;
  await tx.query("select 1 from jobs where company_id = $1 and id = $2 for update", [actor.companyId, id]);
  return findJob(tx, actor, id);
}
