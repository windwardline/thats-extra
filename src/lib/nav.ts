/**
 * Single source of truth for site navigation — used by header, footer and
 * sitemap. The logo is the link home.
 */
export const NAV = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/demo", label: "Demo" },
] as const;

/** In the header and footer, but kept out of the sitemap. */
export const SIGN_IN = { href: "/signin", label: "Sign in" } as const;

/** Public, and in the sitemap, but not worth a place in the header. */
export const PRIVACY = { href: "/privacy", label: "What we keep" } as const;
export const FOOTER_NAV = [...NAV, PRIVACY, SIGN_IN] as const;

/** The menu for a signed-in office. Never in the public menu or sitemap. */
export const OFFICE_NAV = [
  { href: "/app", label: "Jobs" },
  { href: "/app/people", label: "People" },
] as const;
