"use client";

/** A phone keeps things until they are cleared. A tab forgets them when it closes. */
type Where = "phone" | "tab";
const shelf = (where: Where) => (where === "tab" ? sessionStorage : localStorage);

/** What the browser keeps under a key. Private browsing can refuse. */
export const stored = (key: string, where: Where = "phone"): string => {
  try {
    return shelf(where).getItem(key) ?? "";
  } catch {
    return "";
  }
};

export const store = (key: string, value: string | null, where: Where = "phone") => {
  try {
    if (value) shelf(where).setItem(key, value);
    else shelf(where).removeItem(key);
  } catch {
    // The form still works. It just forgets.
  }
};

/**
 * The id a draft was first sent with. It outlives a reload, so sending the
 * same draft again after a lost answer cannot log it twice.
 */
export function keptId(draftKey: string, fresh: string): string {
  const kept = stored(`${draftKey}-id`);
  if (kept) return kept;
  store(`${draftKey}-id`, fresh);
  return fresh;
}

export function clearDraft(draftKey: string) {
  store(draftKey, null);
  store(`${draftKey}-id`, null);
}
