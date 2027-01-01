import type { HistoryLine } from "@/lib/office/extras";
import { BILLING_LABELS, formatDay, formatMoney } from "@/lib/format";
import type { BillingKind } from "@/lib/office/billing";
import type { Trade } from "@/lib/office/jobs";
import { TRADE_LABELS, zoneLabel } from "@/lib/office/labels";

const text = (value: unknown) => (typeof value === "string" ? value : "");

const JOB_FIELDS: Record<string, string> = {
  name: "name",
  gcName: "general contractor",
  trade: "trade",
  timeZone: "time zone",
  noticeDays: "notice days",
};

function jobChanges(detail: Record<string, unknown>): string {
  const plain = (key: string, value: unknown) =>
    value === null
      ? "none"
      : key === "trade"
        ? TRADE_LABELS[value as Trade]
        : key === "timeZone"
          ? zoneLabel(String(value))
          : String(value);
  return Object.entries(detail)
    .map(([key, change]) => {
      const { from, to } = change as { from: unknown; to: unknown };
      return `${JOB_FIELDS[key] ?? key} from ${plain(key, from)} to ${plain(key, to)}`;
    })
    .join("; ");
}

/** One line of a job's or an extra's history, in words. */
export function describe({ kind, detail }: Pick<HistoryLine, "kind" | "detail">): string {
  const entry = () =>
    `${BILLING_LABELS[detail.kind as BillingKind] ?? "Billing"} ${formatMoney(Number(detail.cents ?? 0))}, dated ${formatDay(text(detail.dated))}`;
  switch (kind) {
    case "extra_logged":
      return "Logged the extra";
    case "link_created":
      return "Made a confirmation link";
    case "link_opened":
      return "The link was opened";
    case "extra_answered":
      return detail.answer === "disputed" ? `Disputed it: ${text(detail.reason)}` : "Confirmed asking for it";
    case "extra_revised": {
      const was = (detail.from ?? {}) as Record<string, unknown>;
      const place = text(was.location);
      return `Corrected the request. It read: "${text(was.request)}", asked for by ${text(was.askedBy)}${place ? `, at ${place}` : ""}`;
    }
    case "notes_changed":
      return "Changed the job notes";
    case "extra_voided":
      return `Voided it: ${text(detail.reason)}`;
    case "billing_added":
      return `Added: ${entry()}`;
    case "billing_struck":
      return `Crossed out: ${entry()}`;
    case "change_order_saved":
      return typeof detail.cents === "number" ? `Saved the change order at ${formatMoney(detail.cents)}` : "Saved the change order, not priced yet";
    case "notice_sent":
      return `Marked notice as sent, ${formatDay(text(detail.on))}`;
    case "notice_cleared":
      return "Took back the notice mark";
    case "job_added":
      return "Added the job";
    case "job_changed":
      return `Changed ${jobChanges(detail)}`;
    case "gc_renamed":
      return `Corrected the general contractor’s name from ${text(detail.from)} to ${text(detail.to)}`;
    case "job_closed":
      return "Closed the job";
    case "job_reopened":
      return "Reopened the job";
    case "crew_link_made":
      return "Made a crew link";
    default:
      return "Changed the record";
  }
}
