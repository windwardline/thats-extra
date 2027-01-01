import { logFailure } from "@/lib/auth/log";
import { resolveViewer } from "@/lib/auth/viewer";
import { takeLimit } from "@/lib/db/limits";
import type { Db } from "@/lib/db/types";
import { normalizeEmail } from "@/lib/office/people";

export type SignInDeps = {
  db: Db;
  ownerEmails: string[];
  now: Date;
  sendLink(email: string): Promise<void>;
};
export type SignInAnswer = "sent" | "invalid" | "limited" | "unavailable";

const QUARTER_HOUR = 15 * 60;
const PER_VISITOR = { bucket: "signin-visitor", max: 10, windowSeconds: QUARTER_HOUR };
// Counted per visitor, so one stranger cannot use up someone else's tries.
const PER_ADDRESS = { bucket: "signin-address", max: 3, windowSeconds: QUARTER_HOUR };
const PER_VISITOR_DAY = { bucket: "signin-visitor-sends", max: 10, windowSeconds: 24 * 60 * 60 };
// These two protect inboxes and the mail allowance, so strangers on several
// networks can use them up. People already signed in are not affected.
const PER_RECIPIENT_DAY = { bucket: "signin-address-sends", max: 15, windowSeconds: 24 * 60 * 60 };
// The mail account allows 100 a day across every app that uses it.
const PER_DAY = { bucket: "signin-sends", max: 30, windowSeconds: 24 * 60 * 60 };

/**
 * Answers a request for a sign-in link. The answer is ready before the address
 * is looked up, so neither its words nor its timing say whether the address
 * has access. The caller runs `afterResponse` once the answer has gone out.
 */
export async function requestSignIn(
  deps: SignInDeps,
  input: { email: string; ip: string },
): Promise<{ answer: SignInAnswer; afterResponse?: () => Promise<void> }> {
  const email = normalizeEmail(input.email);
  if (!email) return { answer: "invalid" };
  try {
    if (!(await takeLimit(deps.db, PER_VISITOR, input.ip, deps.now))) return { answer: "limited" };
    if (!(await takeLimit(deps.db, PER_ADDRESS, `${input.ip} ${email}`, deps.now))) return { answer: "limited" };
  } catch (err) {
    logFailure("sign-in: limits unavailable", err);
    return { answer: "unavailable" };
  }
  return { answer: "sent", afterResponse: () => sendIfKnown(deps, email, input.ip) };
}

async function sendIfKnown(deps: SignInDeps, email: string, ip: string): Promise<void> {
  try {
    if (!(await resolveViewer(deps.db, email, deps.ownerEmails))) return;
    if (!(await takeLimit(deps.db, PER_VISITOR_DAY, ip, deps.now))) {
      console.error("sign-in: one visitor reached the daily send limit");
      return;
    }
    if (!(await takeLimit(deps.db, PER_RECIPIENT_DAY, email, deps.now))) {
      console.error("sign-in: one address reached the daily send limit");
      return;
    }
    if (!(await takeLimit(deps.db, PER_DAY, "all", deps.now))) {
      console.error("sign-in: daily send limit reached");
      return;
    }
    await deps.sendLink(email);
  } catch (err) {
    logFailure("sign-in: link not sent", err);
  }
}
