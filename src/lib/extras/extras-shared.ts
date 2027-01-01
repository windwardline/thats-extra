// Types and constants a browser may load. The rest of this folder is the server's.

export type Status = "not_sent" | "waiting" | "confirmed" | "disputed" | "void";

export type RequestInput = { request: string; askedBy: string; location: string };
export type NotesInput = { labor: string; material: string; started: boolean };
export type ExtraInput = RequestInput & NotesInput & { loggedBy: string };

export type Extra = ExtraInput & {
  id: string;
  jobId: string;
  number: number;
  version: number;
  status: Status;
  createdAt: Date;
  voidReason: string | null;
  /** When the office last changed the wording, who asked, or where. */
  correctedAt: Date | null;
  /** The newest link for this version of the request, if one was made. */
  linkMadeAt: Date | null;
  linkExpiresAt: Date | null;
  openedAt: Date | null;
  answeredAt: Date | null;
  answeredName: string | null;
  answer: "confirmed" | "disputed" | null;
  reason: string | null;
  /** The day written notice went to the GC, as YYYY-MM-DD. */
  noticeSentOn: string | null;
};

export const LIMITS = { request: 1_000, location: 160, labor: 500, material: 500, reason: 500 } as const;

/** How long a superintendent has to answer, and to come back to the receipt. */
export const LINK_DAYS = 30;

/** Shown above the buttons, and kept word for word with the answer. */
export const STATEMENT =
  "This confirms who asked for the work. It does not approve a price or change your contract.";

export type Shown = RequestInput & {
  company: string;
  job: string;
  timeZone: string;
  number: number;
  loggedBy: string;
  loggedAt: string;
  correctedAt?: string | null;
  started: boolean;
  statement: string;
};
