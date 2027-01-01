import type { Status } from "@/lib/extras/extras-shared";
import type { BillingKind } from "@/lib/office/billing";

/** "Dec 31, 2026, 2:06 PM", in the job's own time zone. */
export const formatWhen = (at: Date | string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, dateStyle: "medium", timeStyle: "short" })
    .format(new Date(at))
    // Browsers and servers differ on the space before PM.
    .replace(/\u202f/g, " ");

/** A calendar day, YYYY-MM-DD, which belongs to no time zone. */
export const formatDay = (day: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", dateStyle: "medium" }).format(new Date(`${day}T00:00:00Z`));

export const formatMoney = (cents: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);

export const STATUS_LABELS: Record<Status, string> = {
  not_sent: "Not sent",
  waiting: "Waiting",
  confirmed: "Confirmed",
  disputed: "Disputed",
  void: "Void",
};

export const BILLING_LABELS: Record<BillingKind | "not_billed", string> = {
  not_billed: "Not billed",
  submitted: "Submitted",
  approved: "Approved",
  rejected: "Rejected",
  paid: "Paid",
};

/** What the crew texts. The link comes last so a phone shows it whole. */
export function linkMessage(shown: { company: string; job: string; request: string }, link: string): string {
  const request = shown.request.replace(/\s+/g, " ");
  const short = request.length > 80 ? `${request.slice(0, 80).replace(/\s+\S*$/, "").replace(/[,;:.]+$/, "")}…` : request;
  return `${shown.company}: please confirm you asked for this on ${shown.job}: "${short}" ${link}`;
}

/** The first word of a name, for a button like "Text Sam". */
export const firstName = (name: string) => name.trim().split(/[\s,]+/)[0];
