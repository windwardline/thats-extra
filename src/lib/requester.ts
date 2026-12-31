import type { FieldReport } from "@/lib/schema";

export function requestLine(report: FieldReport): string {
  const on = report.requestedOn
    ? `, on ${new Date(`${report.requestedOn}T00:00:00Z`).toLocaleDateString("en-US", {
        dateStyle: "long",
        timeZone: "UTC",
      })}`
    : "";
  return `Requested by: ${report.requestedBy}${on}`;
}

/** A line this long is a paragraph, not a greeting, heading or label. */
const PARAGRAPH_LENGTH = 80;

// The model types non-breaking spaces inside names.
const plain = (s: string) => s.replace(/\s+/g, " ").toLowerCase();

/** Finds a YYYY-MM-DD date in lowercase text, written in any common US form. */
function mentionsDate(text: string, iso: string): boolean {
  const [, month, day] = iso.split("-").map(Number);
  const long = new Date(`${iso}T00:00:00Z`)
    .toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })
    .toLowerCase();
  const name = `(?:${long}|${long.slice(0, 3)}\\.?)`;
  return new RegExp(
    `${iso}|\\b${name} 0?${day}(?!\\d)|\\b0?${day}(?:st|nd|rd|th)? ${name}\\b|\\b0?${month}/0?${day}(?!\\d)`,
  ).test(text);
}

/**
 * Makes sure a draft says who asked for the change, and when. The prompt asks
 * for both and the model still leaves them out, so a missing name or date is
 * added here, after the opening paragraph.
 */
export function nameRequester(draft: string, report: FieldReport): string {
  const name = report.requestedBy.split(",")[0].trim();
  const text = plain(draft);
  const dated = !report.requestedOn || mentionsDate(text, report.requestedOn);
  if (text.includes(plain(name)) && dated) return draft;

  const lines = draft.split("\n");
  const opening = lines.findIndex((line) => line.length >= PARAGRAPH_LENGTH);
  const at = opening === -1 ? lines.length : opening + 1;
  const before = lines.slice(0, at).join("\n").trimEnd();
  const after = lines.slice(at).join("\n").trim();
  return [before, requestLine(report), after].filter(Boolean).join("\n\n");
}
