import type { ExtraInput, Shown } from "@/lib/extras/extras-shared";

/** One made-up job, used on the home page and to start the demo. */
export const SAMPLE_JOB = {
  company: "Windward Electric Co.",
  job: "Midtown Office Renovation",
  gc: "Harborline Construction",
  timeZone: "America/New_York",
  number: 14,
};

export const SAMPLE_EXTRA: ExtraInput = {
  request: "Move 12 light fixtures 6 ft to line up with the new ceiling grid",
  askedBy: "Tom Brandt",
  location: "Level 3, open office",
  loggedBy: "Dave Kowalski",
  labor: "2 electricians, 6 hours each",
  material: "12 whips, 140 ft of MC cable, one day of lift rental",
  started: false,
};

export const SAMPLE_LOGGED_AT = "2026-12-01T19:06:00Z";
export const SAMPLE_ANSWERED_AT = "2026-12-01T19:09:00Z";

export const toShown = (extra: ExtraInput, loggedAt: string, statement: string): Shown => ({
  ...SAMPLE_JOB,
  request: extra.request,
  askedBy: extra.askedBy,
  location: extra.location,
  loggedBy: extra.loggedBy,
  started: extra.started,
  loggedAt,
  statement,
});
