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

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_DAY = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?!\d)/g;
const DAY_MONTH = /\b(\d{1,2})(?:st|nd|rd|th)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/g;
const SLASHES = /\b(\d{1,2})\/(\d{1,2})(?!\d)/g;

/** Finds a YYYY-MM-DD date in lowercase text, written in any common US form. */
function mentionsDate(text: string, iso: string): boolean {
  const [, month, day] = iso.split("-").map(Number);
  const name = MONTHS[month - 1];
  return (
    text.includes(iso) ||
    [...text.matchAll(MONTH_DAY)].some((m) => m[1] === name && Number(m[2]) === day) ||
    [...text.matchAll(DAY_MONTH)].some((m) => m[2] === name && Number(m[1]) === day) ||
    [...text.matchAll(SLASHES)].some((m) => Number(m[1]) === month && Number(m[2]) === day)
  );
}

/** Whole words only, so "Al" is not found inside "also". */
const words = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/**
 * Makes sure a draft says who asked for the change, and when. The prompt asks
 * for both and the model still leaves them out, so a missing name or date is
 * added here, after the opening paragraph.
 */
export function nameRequester(draft: string, report: FieldReport): string {
  const name = report.requestedBy.split(",")[0].trim();
  const text = plain(draft);
  const dated = !report.requestedOn || mentionsDate(text, report.requestedOn);
  if (words(draft).includes(words(name)) && dated) return draft;

  const lines = draft.split("\n");
  const body = lines.map((line) => (/^(to|subject):/i.test(line) ? 0 : line.length));
  const paragraph = body.findIndex((length) => length >= PARAGRAPH_LENGTH);
  const opening = paragraph === -1 ? body.indexOf(Math.max(...body)) : paragraph;
  const at = opening + 1;
  const before = lines.slice(0, at).join("\n").trimEnd();
  const after = lines.slice(at).join("\n").trim();
  return [before, requestLine(report), after].filter(Boolean).join("\n\n");
}
