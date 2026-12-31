import type { Tx } from "@/lib/db/types";
import type { OfficeActor, OwnerActor } from "@/lib/office/result";

export type EventKind =
  | "company_added"
  | "company_suspended"
  | "company_restored"
  | "person_invited"
  | "person_removed"
  | "gc_added"
  | "job_added"
  | "job_changed"
  | "job_closed"
  | "job_reopened";

/** Adds a line to the history, in the same transaction as the change itself. */
export async function addEvent(
  tx: Tx,
  actor: OwnerActor | OfficeActor,
  event: { companyId: string; jobId?: string; kind: EventKind; detail?: Record<string, unknown> },
): Promise<void> {
  await tx.query(
    "insert into events (company_id, job_id, kind, actor_kind, actor_label, detail) values ($1, $2, $3, $4, $5, $6)",
    [event.companyId, event.jobId ?? null, event.kind, actor.kind, actor.email, JSON.stringify(event.detail ?? {})],
  );
}
