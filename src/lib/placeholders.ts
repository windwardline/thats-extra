const PLACEHOLDER = /\[[A-Za-z][^\]\n]*\]/g;

/** A line this short is a sign-off or label, not a sentence. */
const LABEL_LENGTH = 60;

/**
 * Removes lines such as "Phone: [Insert Phone]" that the model adds for facts
 * the report never gave. The prompt forbids them and the model still writes one
 * now and then. Inside a sentence, removal would change the meaning, so that
 * throws and the caller falls back to the sample.
 */
export function dropPlaceholders<T extends Record<string, string>>(pkg: T, report: string): T {
  const invented = (line: string) => (line.match(PLACEHOLDER) ?? []).some((p) => !report.includes(p));
  return Object.fromEntries(
    Object.entries(pkg).map(([key, text]) => {
      const lines = text.split("\n");
      const bad = lines.filter(invented);
      if (bad.length === 0) return [key, text];
      const kept = lines.filter((line) => !invented(line)).join("\n").trim();
      if (!kept || bad.some((line) => line.length > LABEL_LENGTH)) {
        throw new Error(`Groq left a placeholder in ${key}`);
      }
      return [key, kept];
    }),
  ) as T;
}
