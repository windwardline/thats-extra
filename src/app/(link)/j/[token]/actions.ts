"use server";

import { refresh } from "next/cache";
import { attempt } from "@/lib/auth/attempt";
import { getDb } from "@/lib/db/client";
import { crewMay, extraProblem, markSender, sent } from "@/lib/extras/actions-support";
import { isCrewLink, logFromCrew, resendFromCrew } from "@/lib/extras/crew";
import { explain, type SendAnswer } from "@/lib/forms";
import type { Result } from "@/lib/office/result";

const TOO_MANY = "That’s a lot in one hour. Try again in a little while.";
const own = {
  not_found: "This link no longer works. Ask your office for the new one.",
  closed: "This job isn’t taking extras right now. Call your office.",
  already_added: "An earlier try saved this, without your last changes. Reload the page to see it. Your office can correct it.",
};

type Sent = Awaited<ReturnType<typeof logFromCrew>>;

async function send(token: string, work: (now: Date) => Promise<Sent>): Promise<SendAnswer> {
  const now = new Date();
  const result = await attempt(async (): Promise<Result<SendAnswer>> => {
    // Counted only for a link that works, so made-up ones fill nothing.
    if (!(await isCrewLink(getDb(), token))) return { ok: false, reason: "not_found" };
    if (!(await crewMay(getDb(), token, now))) return { ok: true, value: { error: TOO_MANY } };
    const done = await work(now);
    if (!done.ok) return done;
    const { token: made, extra, job } = done.value;
    await markSender(job.id);
    return { ok: true, value: sent(made, extra, { company: job.companyName, job: job.name }) };
  });
  if (!result.ok) return { error: explain(result.reason, own), ...(result.reason === "already_added" ? { saved: true } : {}) };
  refresh();
  return result.value;
}

export async function logExtra(token: string, form: FormData): Promise<SendAnswer> {
  const text = (name: string) => String(form.get(name) ?? "");
  const problem = extraProblem(text);
  if (problem) return problem;
  return send(String(token), (now) =>
    logFromCrew(
      getDb(),
      String(token),
      text("id"),
      {
        request: text("request"),
        askedBy: text("askedBy"),
        location: text("location"),
        loggedBy: text("loggedBy"),
        labor: text("labor"),
        material: text("material"),
        started: form.get("started") === "on",
      },
      now,
    ),
  );
}

export async function resend(token: string, extraId: string, name: string): Promise<SendAnswer> {
  return send(String(token), (now) => resendFromCrew(getDb(), String(token), String(extraId), String(name), now));
}
