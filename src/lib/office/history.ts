import type { HistoryLine } from "@/lib/office/extras";
import { BILLING_LABELS, formatDay, formatMoney } from "@/lib/format";
import type { BillingKind } from "@/lib/office/billing";

const text = (value: unknown) => (typeof value === "string" ? value : "");

/** One line of an extra's history, in words. */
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
      return "Saved the change order";
    case "notice_sent":
      return `Marked notice as sent, ${formatDay(text(detail.on))}`;
    case "notice_cleared":
      return "Took back the notice mark";
    default:
      return "Changed the record";
  }
}
