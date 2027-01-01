import type { Extra } from "@/lib/extras/extras-shared";
import { firstName, formatMoney } from "@/lib/format";
import type { BillingKind } from "@/lib/office/billing";

// What to show about an extra, from its record and the time. Runs in the
// browser too: the demo ends on the same list the office works from.

export type Work = Pick<
  Extra,
  "askedBy" | "status" | "createdAt" | "linkMadeAt" | "linkExpiresAt" | "openedAt" | "answeredName" | "noticeSentOn"
> & {
  timeZone: string;
  /** Days the contract allows for written notice. */
  noticeDays: number | null;
  /** The amount on the change order, in cents. */
  priced: number | null;
  /** The newest billing entry that counts. */
  billing: BillingKind | null;
  submitted: number | null;
  approved: number | null;
  /** Everything paid so far. */
  paid: number | null;
};

const DAY = 24 * 60 * 60 * 1_000;

/** The calendar day there at that moment, as YYYY-MM-DD. */
export const dayIn = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(at);

const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);
const shortDay = (day: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(new Date(day));

/**
 * The last day for written notice, or null when none is owed. Submitting a
 * price does not end it: whether that counts as notice is for the contract.
 */
export function noticeDue(w: Pick<Work, "status" | "createdAt" | "timeZone" | "noticeDays" | "noticeSentOn" | "billing">): string | null {
  if (!w.noticeDays || w.noticeSentOn || w.status === "void") return null;
  if (w.billing === "approved" || w.billing === "paid") return null;
  return addDays(dayIn(w.createdAt, w.timeZone), w.noticeDays);
}

/** "Notice due Jan 10", or that it is today, or that the day has passed. */
export function noticeWords(due: string, today: string): string {
  if (due < today) return `Notice was due ${shortDay(due)}`;
  return due === today ? "Notice due today" : `Notice due ${shortDay(due)}`;
}

export const ranOut = (w: Pick<Work, "status" | "linkExpiresAt">, now: Date) =>
  w.status === "waiting" && !!w.linkExpiresAt && w.linkExpiresAt <= now;

/** `notice` is set when a notice date is close or past. It stands beside the other work. */
export type Step = { rank: number; words?: string; notice?: string };

/** How many days ahead a notice date goes to the top. */
const SOON = 3;

/** What the office should do next, or null when it is someone else's turn. The lowest rank comes first. */
export function nextStep(w: Work, now: Date): Step | null {
  if (w.status === "void") return null;
  const today = dayIn(now, w.timeZone);
  const due = noticeDue(w);
  const step = work(w, now);
  if (!due || due > addDays(today, SOON)) return step;
  return { ...step, notice: noticeWords(due, today), rank: due < today ? 0 : 1 };
}

function work(w: Work, now: Date): Step | null {
  if (w.status === "disputed") return { words: "Correct the request", rank: 2 };
  if (w.billing === "rejected") return { words: "Rejected by the GC", rank: 3 };
  if (w.billing === "submitted") return null;
  if (w.billing) {
    const owed = (w.approved ?? w.submitted ?? 0) - (w.paid ?? 0);
    return owed > 0 ? { words: `${formatMoney(owed)} still to collect`, rank: 10 } : null;
  }
  if (w.status === "confirmed") {
    return w.priced === null ? { words: "Needs a price", rank: 4 } : { words: "Ready to submit", rank: 5 };
  }
  const name = firstName(w.askedBy);
  if (ranOut(w, now)) return { words: "Make a new link", rank: 6 };
  if (w.status === "not_sent") return { words: "Make the link", rank: 7 };
  const since = (at: Date | null) => (at ? now.getTime() - at.getTime() : 0);
  if (w.openedAt) return since(w.openedAt) > 2 * DAY ? { words: `Ask ${name} for an answer`, rank: 8 } : null;
  return since(w.linkMadeAt) > DAY ? { words: `Remind ${name} to open it`, rank: 9 } : null;
}

/** Where the answer stands. We know a link was made and opened, never that it was sent. */
export function standing(
  w: Pick<Work, "status" | "askedBy" | "answeredName" | "openedAt" | "linkExpiresAt">,
  now: Date,
): string {
  const name = firstName(w.askedBy);
  switch (w.status) {
    case "not_sent":
      return "Link not made yet";
    case "waiting":
      if (ranOut(w, now)) return `${name}’s link ran out`;
      return w.openedAt ? `${name} opened it, no answer yet` : "Link made, not opened yet";
    case "confirmed":
      return `Confirmed by ${w.answeredName}`;
    case "disputed":
      return `Disputed by ${w.answeredName}`;
    case "void":
      return "Void";
  }
}
