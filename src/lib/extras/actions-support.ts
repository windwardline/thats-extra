import { cookies, headers } from "next/headers";
import { takeLimit, type Limit } from "@/lib/db/limits";
import type { Db } from "@/lib/db/types";
import type { Extra } from "@/lib/extras/extras";
import type { SendAnswer } from "@/lib/forms";
import { linkMessage } from "@/lib/format";
import { SITE_URL } from "@/lib/site";

/** The host comes from our own settings, never from the request. */
export const crewUrl = (token: string) => `${SITE_URL}/j/${token}`;
export const confirmUrl = (token: string) => `${SITE_URL}/c/${token}`;

const cookieName = (jobId: string) => `te-sent-${jobId}`;

/**
 * Marks this phone as one that sends links for the job, so it cannot also
 * answer them. It stops a mistake, not a determined cheat, and the record says
 * who answered "from the link", never that anyone was verified.
 */
export async function markSender(jobId: string): Promise<void> {
  (await cookies()).set(cookieName(jobId), "1", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/c",
    maxAge: 60 * 60 * 24 * 365,
  });
}
export const isSender = async (jobId: string) => (await cookies()).has(cookieName(jobId));

/** Vercel sets x-real-ip itself, so a visitor cannot choose it. */
export const visitor = async () => {
  const h = await headers();
  return { ip: h.get("x-real-ip") ?? "unknown", browser: h.get("user-agent") ?? "unknown" };
};

const HOUR = 60 * 60;
const CREW: Limit = { bucket: "crew-hour", max: 60, windowSeconds: HOUR };
const ANSWERS: Limit = { bucket: "answer-hour", max: 60, windowSeconds: HOUR };
export const crewMay = async (db: Db, token: string, now: Date) => takeLimit(db, CREW, token, now);
export const visitorMay = async (db: Db, ip: string, now: Date) => takeLimit(db, ANSWERS, ip, now);

export function sent(token: string, extra: Extra, about: { company: string; job: string }): SendAnswer {
  const link = confirmUrl(token);
  return {
    sent: { id: extra.id, link, message: linkMessage({ ...about, request: extra.request }, link), askedBy: extra.askedBy },
  };
}

/** What to fix in an extra, in the order the form asks for it. */
export function extraProblem(text: (name: string) => string): { field: string; error: string } | null {
  if (!text("request").trim()) return { field: "request", error: "Write what they asked you to do." };
  if (!text("askedBy").trim()) return { field: "askedBy", error: "Write the name of the person who asked." };
  if (!text("loggedBy").trim()) return { field: "loggedBy", error: "Write your name." };
  return null;
}
