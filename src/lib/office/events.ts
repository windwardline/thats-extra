import type { Tx } from "@/lib/db/types";
import type { Actor } from "@/lib/office/result";

export type EventKind =
  | "company_added"
  | "company_renamed"
  | "company_suspended"
  | "company_restored"
  | "person_invited"
  | "person_removed"
  | "gc_added"
  | "gc_renamed"
  | "job_added"
  | "job_changed"
  | "job_closed"
  | "job_reopened"
  | "crew_link_made"
  | "extra_logged"
  | "extra_revised"
  | "extra_voided"
  | "notes_changed"
  | "link_created"
  | "link_opened"
  | "extra_answered"
  | "billing_added"
  | "billing_struck"
  | "change_order_saved"
  | "notice_sent"
  | "notice_cleared";

/** Adds a line to the history, in the same transaction as the change itself. */
export async function addEvent(
  tx: Tx,
  actor: Actor,
  event: { companyId: string; jobId?: string; extraId?: string; kind: EventKind; detail?: Record<string, unknown> },
): Promise<void> {
  await tx.query(
    "insert into events (company_id, job_id, extra_id, kind, actor_kind, actor_label, detail) values ($1, $2, $3, $4, $5, $6, $7)",
    [
      event.companyId,
      event.jobId ?? null,
      event.extraId ?? null,
      event.kind,
      actor.kind,
      "email" in actor ? actor.email : actor.name,
      JSON.stringify(event.detail ?? {}),
    ],
  );
}
