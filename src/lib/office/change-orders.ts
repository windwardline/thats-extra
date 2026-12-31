import { z } from "zod";
import { asCompany, isId } from "@/lib/db/scope";
import type { Db } from "@/lib/db/types";
import { lockExtra, type Extra } from "@/lib/extras/extras";
import { addEvent } from "@/lib/office/events";
import { nameSchema } from "@/lib/office/names";
import { officeWrite, ok, refuse, type OfficeActor, type Result } from "@/lib/office/result";

export const ORDER_LIMITS = { title: 120, scope: 4_000, labor: 1_000, material: 1_000, schedule: 1_000 } as const;
const orderSchema = z.object({
  title: nameSchema,
  scope: z.string().trim().min(1).max(ORDER_LIMITS.scope),
  labor: z.string().trim().max(ORDER_LIMITS.labor),
  material: z.string().trim().max(ORDER_LIMITS.material),
  schedule: z.string().trim().max(ORDER_LIMITS.schedule),
  cents: z.int().min(0).max(99_999_999_999).nullable(),
});
const seenSchema = z.object({
  version: z.int().min(1),
  status: z.enum(["not_sent", "waiting", "confirmed", "disputed"]),
});
export type OrderInput = z.infer<typeof orderSchema>;
/** `version` and `status` are the extra's own when this was last saved. */
export type ChangeOrder = OrderInput & { version: number; status: string; updatedAt: Date };

export async function getChangeOrder(db: Db, actor: OfficeActor, extraId: string): Promise<ChangeOrder | null> {
  if (!isId(extraId)) return null;
  const [order] = await asCompany(db, actor.companyId, (tx) =>
    tx.query<ChangeOrder>(
      `select version, status, title, scope, labor, material, schedule, amount_cents::float8 as cents,
              updated_at as "updatedAt"
         from change_orders where company_id = $1 and extra_id = $2`,
      [actor.companyId, extraId],
    ),
  );
  return order ?? null;
}

/**
 * The request was corrected or disputed after this was saved, so its wording
 * may be wrong. A confirmation changes nothing here: the document prints it
 * from the record.
 */
export const isOutOfDate = (order: ChangeOrder, extra: Extra): boolean =>
  order.version !== extra.version || (order.status !== extra.status && extra.status === "disputed");

export async function saveChangeOrder(
  db: Db,
  actor: OfficeActor,
  extraId: string,
  /** The extra as the page showed it. Wording saved from an old page stays marked as old. */
  seen: Pick<ChangeOrder, "version" | "status">,
  input: OrderInput,
): Promise<Result<null>> {
  const parsed = orderSchema.safeParse(input);
  const from = seenSchema.safeParse(seen);
  if (!parsed.success || !from.success) return refuse("invalid");
  const o = parsed.data;
  return officeWrite(db, actor, async (tx) => {
    const extra = await lockExtra(tx, actor.companyId, extraId);
    if (!extra) return refuse("not_found");
    if (extra.status === "void") return refuse("void");
    await tx.query(
      `insert into change_orders (extra_id, company_id, version, status, title, scope, labor, material, schedule, amount_cents)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       on conflict (extra_id) do update set version = $3, status = $4, title = $5, scope = $6, labor = $7,
         material = $8, schedule = $9, amount_cents = $10, updated_at = clock_timestamp()`,
      [extraId, actor.companyId, from.data.version, from.data.status, o.title, o.scope, o.labor, o.material, o.schedule, o.cents],
    );
    await addEvent(tx, actor, {
      companyId: actor.companyId,
      jobId: extra.jobId,
      extraId,
      kind: "change_order_saved",
      detail: { title: o.title, cents: o.cents },
    });
    return ok(null);
  });
}
