import { z } from "zod";
import { asCompany, isId } from "@/lib/db/scope";
import type { Db } from "@/lib/db/types";
import { lockExtra } from "@/lib/extras/extras";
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

/** "$1,250.50" as cents. Null for anything that is not an amount of money. */
export function toCents(input: string): number | null {
  const text = input.replace(/[$,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) return null;
  const [dollars, part = ""] = text.split(".");
  return Number(dollars) * 100 + Number(part.padEnd(2, "0"));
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
      const [same] = await tx.query("select 1 from billing_entries where company_id = $1 and id = $2 and extra_id = $3", [
        actor.companyId,
        id,
        extraId,
      ]);
      return same ? ok(null) : refuse("not_found");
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

export type JobSummary = Money & {
  jobId: string;
  notSent: number;
  waiting: number;
  confirmed: number;
  disputed: number;
};

/** Counts and dollars for every job. Voided extras are left out. */
export function summarizeJobs(db: Db, actor: OfficeActor): Promise<JobSummary[]> {
  return asCompany(db, actor.companyId, (tx) =>
    tx.query<JobSummary>(
      `with money as (
         select e.id,
                (array_agg(b.amount_cents order by b.dated desc, b.created_at desc) filter (where b.kind = 'submitted'))[1] as submitted,
                (array_agg(b.amount_cents order by b.dated desc, b.created_at desc) filter (where b.kind = 'approved'))[1] as approved,
                sum(b.amount_cents) filter (where b.kind = 'paid') as paid
           from extras e join billing_entries b on b.company_id = e.company_id and b.extra_id = e.id and b.struck_at is null
          where e.company_id = $1 group by e.id
       )
       select e.job_id as "jobId",
              (count(*) filter (where e.status = 'not_sent'))::int as "notSent",
              (count(*) filter (where e.status = 'waiting'))::int as waiting,
              (count(*) filter (where e.status = 'confirmed'))::int as confirmed,
              (count(*) filter (where e.status = 'disputed'))::int as disputed,
              coalesce(sum(m.submitted), 0)::float8 as submitted,
              coalesce(sum(m.approved), 0)::float8 as approved,
              coalesce(sum(m.paid), 0)::float8 as paid
         from extras e left join money m on m.id = e.id
        where e.company_id = $1 and e.status <> 'void'
        group by e.job_id order by e.job_id`,
      [actor.companyId],
    ),
  );
}

export type ExportRow = {
  job: string;
  gc: string;
  number: number;
  status: string;
  request: string;
  askedBy: string;
  location: string;
  loggedBy: string;
  loggedAt: Date;
  timeZone: string;
  answeredBy: string | null;
  answeredAt: Date | null;
  labor: string;
  material: string;
  entryKind: BillingKind | null;
  entryDated: string | null;
  entryCents: number | null;
  entryNote: string | null;
};

/** Every extra, with one row for each billing entry that still counts. */
export function exportRows(db: Db, actor: OfficeActor): Promise<ExportRow[]> {
  return asCompany(db, actor.companyId, (tx) =>
    tx.query<ExportRow>(
      `select j.name as job, g.name as gc, e.number, e.status, e.request, e.asked_by as "askedBy", e.location,
              e.logged_by as "loggedBy", e.created_at as "loggedAt", j.time_zone as "timeZone",
              c.answered_name as "answeredBy", c.answered_at as "answeredAt", e.labor, e.material,
              b.kind as "entryKind", b.dated::text as "entryDated", b.amount_cents::float8 as "entryCents", b.note as "entryNote"
         from extras e
         join jobs j on j.company_id = e.company_id and j.id = e.job_id
         join gcs g on g.company_id = j.company_id and g.id = j.gc_id
         left join confirmations c
           on c.company_id = e.company_id and c.extra_id = e.id and c.version = e.version and c.answer is not null
         left join billing_entries b on b.company_id = e.company_id and b.extra_id = e.id and b.struck_at is null
        where e.company_id = $1
        order by j.name, j.id, e.number, b.dated, b.created_at`,
      [actor.companyId],
    ),
  );
}
