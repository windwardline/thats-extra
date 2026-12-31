"use server";

import type { AnswerGiven } from "@/components/confirm-ticket";
import { attempt } from "@/lib/auth/attempt";
import { logFailure } from "@/lib/auth/log";
import { getDb } from "@/lib/db/client";
import { isSender, visitor, visitorMay } from "@/lib/extras/actions-support";
import { answerConfirmation, markOpened, viewConfirmation } from "@/lib/extras/confirm";
import { explain } from "@/lib/forms";

export async function opened(token: string): Promise<void> {
  try {
    const db = getDb();
    const now = new Date();
    const view = await viewConfirmation(db, String(token), now);
    // The sender checking their own link is not the superintendent opening it.
    if (view.state === "open" && !(await isSender(view.jobId))) await markOpened(db, String(token), now);
  } catch (err) {
    logFailure("confirm: opening not noted", err);
  }
}

export async function giveAnswer(
  token: string,
  input: { answer: "confirmed" | "disputed"; name: string; reason: string },
): Promise<{ receipt: AnswerGiven } | { error: string; field?: string }> {
  const name = String(input?.name ?? "");
  const reason = String(input?.reason ?? "");
  if (!name.trim()) return { field: "name", error: "Write your name." };
  if (input.answer === "disputed" && !reason.trim()) return { field: "reason", error: "Write what's not right, even a few words." };
  const result = await attempt<{ receipt: AnswerGiven } | { error: string }>(async () => {
    const db = getDb();
    const now = new Date();
    const { ip, browser } = await visitor();
    if (!(await visitorMay(db, ip, now))) return { ok: true, value: { error: "Too many tries. Wait a little, then try again." } };
    const view = await viewConfirmation(db, String(token), now);
    if (view.state === "open" && (await isSender(view.jobId))) {
      return { ok: true, value: { error: "This phone sent the link, so it can't answer it." } };
    }
    const done = await answerConfirmation(db, String(token), { answer: input.answer, name, reason, ip, browser }, now);
    if (!done.ok) return done;
    return { ok: true, value: { receipt: { ...done.value, at: done.value.at.toISOString() } } };
  });
  if (!result.ok) {
    return { error: explain(result.reason, { not_found: "This link has been replaced or has run out. Ask for a new one." }) };
  }
  return result.value;
}
