import type { Db, Tx } from "@/lib/db/types";
import { asCompany } from "@/lib/db/scope";

export type Refusal = "invalid" | "suspended" | "in_use" | "last_user" | "not_found";
export type Result<T> = { ok: true; value: T } | { ok: false; reason: Refusal };
export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const refuse = (reason: Refusal): { ok: false; reason: Refusal } => ({ ok: false, reason });

export type OwnerActor = { kind: "owner"; email: string };
export type OfficeActor = { kind: "office"; email: string; userId: string; companyId: string };

/** Every change an office makes. A suspended company can read but not write. */
export function officeWrite<T>(
  db: Db,
  actor: OfficeActor,
  fn: (tx: Tx) => Promise<Result<T>>,
): Promise<Result<T>> {
  return asCompany(db, actor.companyId, async (tx) => {
    const [company] = await tx.query<{ suspended: boolean }>(
      "select suspended_at is not null as suspended from companies where id = $1",
      [actor.companyId],
    );
    if (!company) return refuse("not_found");
    return company.suspended ? refuse("suspended") : fn(tx);
  });
}
