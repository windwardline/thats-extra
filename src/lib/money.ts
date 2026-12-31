/** "$1,250.50" as cents. Null for anything that is not an amount of money. */
export function readDollars(input: string): number | null {
  const text = input.replace(/[$,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) return null;
  const [dollars, part = ""] = text.split(".");
  return Number(dollars) * 100 + Number(part.padEnd(2, "0"));
}
