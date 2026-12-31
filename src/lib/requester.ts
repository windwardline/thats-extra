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

/**
 * Makes sure a draft says who asked for the change. The prompt asks for it and
 * the model still leaves it out, so a missing name is added here, after the
 * opening paragraph.
 */
export function nameRequester(draft: string, report: FieldReport): string {
  const name = report.requestedBy.split(",")[0].trim();
  if (plain(draft).includes(plain(name))) return draft;

  const lines = draft.split("\n");
  const opening = lines.findIndex((line) => line.length >= PARAGRAPH_LENGTH);
  const at = opening === -1 ? lines.length : opening + 1;
  const before = lines.slice(0, at).join("\n").trimEnd();
  const after = lines.slice(at).join("\n").trim();
  return [before, requestLine(report), after].filter(Boolean).join("\n\n");
}
