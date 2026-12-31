import type { ExportRow } from "@/lib/office/billing";

const HEAD = [
  "Job", "General contractor", "Extra", "Status", "Request", "Asked by", "Location", "Logged by", "Logged", "Answered by",
  "Answered", "Labor", "Material", "Billing", "Billing date", "Amount", "Billing note",
];

/** A spreadsheet runs a cell that starts with one of these as a formula. */
const safe = (text: string) => (/^[=+\-@\t\r]/.test(text) ? `'${text}` : text);
const cell = (value: string | number | null) => {
  const text = typeof value === "number" ? String(value) : safe(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** A date and time in the job's own zone, in a form spreadsheets sort. */
const when = (at: Date | null, timeZone: string) =>
  at
    ? new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "short" }).format(at)
    : "";

export function toCsv(rows: ExportRow[]): string {
  const lines = rows.map((r) =>
    [
      r.job, r.gc, r.number, r.status.replace("_", " "), r.request, r.askedBy, r.location, r.loggedBy,
      when(r.loggedAt, r.timeZone), r.answeredBy, when(r.answeredAt, r.timeZone), r.labor, r.material,
      r.entryKind, r.entryDated, r.entryCents === null ? "" : (r.entryCents / 100).toFixed(2), r.entryNote,
    ].map(cell).join(","),
  );
  return [HEAD.join(","), ...lines].join("\r\n") + "\r\n";
}
