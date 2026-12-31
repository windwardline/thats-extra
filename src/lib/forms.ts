import type { Refusal } from "@/lib/office/result";

/** What a form shows after it is sent. `field` names the one to correct. */
export type FormState =
  | { error: string; field?: string }
  | { done: string; copy?: string }
  | null;

/** What logging or sending an extra answers with: the link, once, or a problem. */
export type SendAnswer =
  | { error: string; field?: string }
  | { sent: { id: string; link: string; message: string; askedBy: string } }
  | null;

export type Failure = Refusal | "unavailable";

export const NOT_SAVED = "That didn't save. Try again in a few minutes.";
export const NO_CONNECTION = "That didn't save. Check your connection, then try again.";
export const PAUSED = "This account is paused. You can read your records but not add to them.";

/** The words for a refusal. A form passes its own where these are too vague. */
export function explain(reason: Failure, own: Partial<Record<Failure, string>> = {}): string {
  const words: Record<Failure, string> = {
    invalid: "Check what you entered, then try again.",
    suspended: PAUSED,
    in_use: "That address can't be added. It's already in use.",
    last_user: "Invite someone else first. A company needs at least one person.",
    not_found: "That's no longer here. Reload the page.",
    removed: "You no longer have access.",
    already_added: "An earlier try already saved this. Reload the page to see it.",
    closed: "This job is closed. The office can reopen it.",
    answered: "This was already answered. Reload the page to see the answer.",
    void: "This extra was voided.",
    unavailable: NOT_SAVED,
  };
  return own[reason] ?? words[reason];
}
