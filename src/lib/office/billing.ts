import { z } from "zod";
import { asCompany, isId } from "@/lib/db/scope";
import type { Db } from "@/lib/db/types";
import { lockExtra, type Status } from "@/lib/extras/extras";
import { addEvent } from "@/lib/office/events";
import { officeWrite, ok, refuse, type OfficeActor, type Result } from "@/lib/office/result";

export const BILLING_KINDS = ["submitted", "approved", "rejected", "paid"] as const;
export type BillingKind = (typeof BILLING_KINDS)[number];
/** `dated` is YYYY-MM-DD: the day on the paperwork, not a moment in time. */
export type BillingEntry = {
  id: string;
  kind: BillingKind;
  cents: number;
  dated: string;
  note: string;
  struck: boolean;
};
export type Money = { submitted: number; approved: number; paid: number };

const entrySchema = z.object({
  kind: z.enum(BILLING_KINDS),
  cents: z.int().min(0).max(99_999_999_999),
  dated: z.iso.date(),
  note: z.string().trim().max(300),
});
export type EntryInput = z.input<typeof entrySchema>;

const ENTRY = `select id, kind, amount_cents::float8 as cents, dated::text as dated, note, struck_at is not null as struck
                 from billing_entries where company_id = $1`;

export async function listBilling(db: Db, actor: OfficeActor, extraId: string): Promise<BillingEntry[]> {
  if (!isId(extraId)) return [];
  return asCompany(db, actor.companyId, (tx) =>
    tx.query<BillingEntry>(`${ENTRY} and extra_id = $2 order by dated, created_at`, [actor.companyId, extraId]),
  );
}

/** The caller makes the id, so a retry adds one entry. */
export async function addBilling(
  db: Db,
  actor: OfficeActor,
  extraId: string,
  id: string,
  input: EntryInput,
): Promise<Result<null>> {
  const parsed = entrySchema.safeParse(input);
  if (!parsed.success || !isId(id)) return refuse("invalid");
  const { kind, cents, dated, note } = parsed.data;
  return officeWrite(db, actor, async (tx) => {
    const extra = await lockExtra(tx, actor.companyId, extraId);
    if (!extra) return refuse("not_found");
    if (extra.status === "void") return refuse("void");
    const added = await tx.query(
      `insert into billing_entries (id, company_id, extra_id, kind, amount_cents, dated, note)
       values ($1, $2, $3, $4, $5, $6, $7) on conflict (id) do nothing returning id`,
      [id, actor.companyId, extraId, kind, cents, dated, note],
    );
    if (!added.length) {
      const [same] = await tx.query<BillingEntry>(`${ENTRY} and extra_id = $2 and id = $3`, [actor.companyId, extraId, id]);
      if (!same) return refuse("not_found");
      const matches = same.kind === kind && same.cents === cents && same.dated === dated && same.note === note;
      return matches ? ok(null) : refuse("already_added");
    }
    await addEvent(tx, actor, {
      companyId: actor.companyId,
      jobId: extra.jobId,
      extraId,
      kind: "billing_added",
      detail: { kind, cents, dated, ...(note ? { note } : {}) },
    });
    return ok(null);
  });
}

/** Takes an entry out of the totals. The line stays, crossed out. */
export function strikeBilling(db: Db, actor: OfficeActor, extraId: string, id: string): Promise<Result<null>> {
  return officeWrite(db, actor, async (tx) => {
    const extra = await lockExtra(tx, actor.companyId, extraId);
    if (!extra || !isId(id)) return refuse("not_found");
    const [entry] = await tx.query<{ kind: BillingKind; cents: number; dated: string }>(
      `update billing_entries set struck_at = clock_timestamp()
        where company_id = $1 and extra_id = $2 and id = $3 and struck_at is null
        returning kind, amount_cents::float8 as cents, dated::text as dated`,
      [actor.companyId, extraId, id],
    );
    if (!entry) return refuse("not_found");
    await addEvent(tx, actor, {
      companyId: actor.companyId,
      jobId: extra.jobId,
      extraId,
      kind: "billing_struck",
      detail: entry,
    });
    return ok(null);
  });
}

/** The latest submitted and approved amounts, and everything paid. */
export function totals(entries: BillingEntry[]): Money {
  const live = entries.filter((e) => !e.struck);
  const last = (kind: BillingKind) => live.findLast((e) => e.kind === kind)?.cents ?? 0;
  const paid = live.filter((e) => e.kind === "paid").reduce((sum, e) => sum + e.cents, 0);
  return { submitted: last("submitted"), approved: last("approved"), paid };
}

/** Where the money stands: the newest entry that still counts. */
export const billingStatus = (entries: BillingEntry[]): BillingKind | "not_billed" =>
  entries.findLast((e) => !e.struck)?.kind ?? "not_billed";

/** What counts for each extra: the latest submitted and approved, and all of what was paid. */
export const MONEY = `with money as (
         select extra_id as id,
                (array_agg(kind order by dated desc, created_at desc))[1] as billing,
                (array_agg(amount_cents order by dated desc, created_at desc) filter (where kind = 'submitted'))[1] as submitted,
                (array_agg(amount_cents order by dated desc, created_at desc) filter (where kind = 'approved'))[1] as approved,
                sum(amount_cents) filter (where kind = 'paid') as paid
           from billing_entries where company_id = $1 and struck_at is null group by extra_id
       )`;

export type JobSummary = Money & {
  jobId: string;
  notSent: number;
  waiting: number;
  confirmed: number;
  disputed: number;
  voided: number;
};

/** Counts and dollars for every job. Voided extras are counted apart and left out of the dollars. */
export function summarizeJobs(db: Db, actor: OfficeActor): Promise<JobSummary[]> {
  return asCompany(db, actor.companyId, (tx) =>
    tx.query<JobSummary>(
      `${MONEY}
       select e.job_id as "jobId",
              (count(*) filter (where e.status = 'not_sent'))::int as "notSent",
              (count(*) filter (where e.status = 'waiting'))::int as waiting,
              (count(*) filter (where e.status = 'confirmed'))::int as confirmed,
              (count(*) filter (where e.status = 'disputed'))::int as disputed,
              (count(*) filter (where e.status = 'void'))::int as voided,
              coalesce(sum(m.submitted), 0)::float8 as submitted,
              coalesce(sum(m.approved), 0)::float8 as approved,
              coalesce(sum(m.paid), 0)::float8 as paid
         from extras e left join money m on m.id = e.id and e.status <> 'void'
        where e.company_id = $1
        group by e.job_id order by e.job_id`,
      [actor.companyId],
    ),
  );
}

export type ExportRow = {
  job: string;
  gc: string;
  number: number;
  status: Status;
  request: string;
  askedBy: string;
  location: string;
  loggedBy: string;
  loggedAt: Date;
  timeZone: string;
  noticeDays: number | null;
  noticeSentOn: string | null;
  answeredBy: string | null;
  answeredAt: Date | null;
  labor: string;
  material: string;
  billing: BillingKind | null;
  submitted: number | null;
  approved: number | null;
  paid: number | null;
};

/** Every extra on a row of its own. A voided one shows no amounts, so a column adds up to what the pages show. */
export function exportRows(db: Db, actor: OfficeActor): Promise<ExportRow[]> {
  return asCompany(db, actor.companyId, (tx) =>
    tx.query<ExportRow>(
      `${MONEY}
       select j.name as job, g.name as gc, e.number, e.status, e.request, e.asked_by as "askedBy", e.location,
              e.logged_by as "loggedBy", e.created_at as "loggedAt", j.time_zone as "timeZone",
              j.notice_days as "noticeDays", e.notice_sent_on::text as "noticeSentOn",
              c.answered_name as "answeredBy", c.answered_at as "answeredAt", e.labor, e.material,
              m.billing, m.submitted::float8 as submitted, m.approved::float8 as approved, m.paid::float8 as paid
         from extras e
         join jobs j on j.company_id = e.company_id and j.id = e.job_id
         join gcs g on g.company_id = j.company_id and g.id = j.gc_id
         left join confirmations c
           on c.company_id = e.company_id and c.extra_id = e.id and c.version = e.version and c.answer is not null
         left join money m on m.id = e.id and e.status <> 'void'
        where e.company_id = $1
        order by j.name, j.id, e.number`,
      [actor.companyId],
    ),
  );
}
