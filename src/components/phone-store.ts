"use client";

/** What the browser keeps under a key. Private browsing can refuse. */
export const stored = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
};

export const store = (key: string, value: string | null) => {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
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
