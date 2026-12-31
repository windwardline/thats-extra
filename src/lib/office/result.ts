import type { Db, Tx } from "@/lib/db/types";
import { asCompany } from "@/lib/db/scope";

export type Refusal = "invalid" | "suspended" | "in_use" | "last_user" | "not_found" | "removed" | "already_added" | "closed" | "answered" | "void" | "changed";
export type Result<T> = { ok: true; value: T } | { ok: false; reason: Refusal };
export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const refuse = (reason: Refusal): { ok: false; reason: Refusal } => ({ ok: false, reason });

export type OwnerActor = { kind: "owner"; email: string };
export type OfficeActor = { kind: "office"; email: string; userId: string; companyId: string };

/** Someone holding a job's crew link. The name is what they typed. */
export type CrewActor = { kind: "crew"; name: string; companyId: string };
/** Someone answering a confirmation link. The name is what they typed. */
export type GcActor = { kind: "gc"; name: string; companyId: string };
export type Actor = OwnerActor | OfficeActor | CrewActor | GcActor;

/**
 * Every change an office makes. It refuses a suspended company, and someone
 * removed since their page loaded. Reads do not check: each page looks the
 * person up before it reads. The membership check takes no lock: removeColleague locks everyone, and two would deadlock.
 */
export function officeWrite<T>(
  db: Db,
  actor: OfficeActor,
  fn: (tx: Tx) => Promise<Result<T>>,
): Promise<Result<T>> {
  return asCompany(db, actor.companyId, async (tx) => {
    const [member] = await tx.query<{ suspended: boolean }>(
      `select c.suspended_at is not null as suspended
         from office_users u join companies c on c.id = u.company_id
        where u.company_id = $1 and u.id = $2 and u.removed_at is null`,
      [actor.companyId, actor.userId],
    );
    if (!member) return refuse("removed");
    return member.suspended ? refuse("suspended") : fn(tx);
  });
}
