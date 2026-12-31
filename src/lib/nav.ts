/**
 * Single source of truth for site navigation — used by header, footer and
 * sitemap. The logo is the link home.
 */
export const NAV = [
  { href: "/demo", label: "Demo" },
  { href: "/workflow", label: "How It Works" },
] as const;

/** The menu for a signed-in office. Never in the public menu or sitemap. */
export const OFFICE_NAV = [
  { href: "/app", label: "Jobs" },
  { href: "/app/people", label: "People" },
] as const;
