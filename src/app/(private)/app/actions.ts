"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { attempt } from "@/lib/auth/attempt";
import { ownerEmails } from "@/lib/auth/config";
import { logFailure } from "@/lib/auth/log";
import { endSession } from "@/lib/auth/supabase";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { explain, type FormState } from "@/lib/forms";
import { addGc, renameGc } from "@/lib/office/gcs";
import { invitation } from "@/lib/office/invitation";
import { addJob, setJobClosed, updateJob, type Job, type JobInput, type Trade } from "@/lib/office/jobs";
import { TRADE_LABELS } from "@/lib/office/labels";
import { nameSchema } from "@/lib/office/names";
import { inviteColleague, removeColleague } from "@/lib/office/people";
import type { OfficeActor, Result } from "@/lib/office/result";

export async function createJob(form: FormData): Promise<FormState> {
  return saveJob(form, (actor, input) => addJob(getDb(), actor, String(form.get("id")), input));
}

export async function correctJob(jobId: string, seen: JobInput, form: FormData): Promise<FormState> {
  return saveJob(form, (actor, input) => updateJob(getDb(), actor, jobId, seen, input));
}

async function saveJob(
  form: FormData,
  save: (actor: OfficeActor, input: JobInput) => Promise<Result<Job>>,
): Promise<FormState> {
  const text = (name: string) => String(form.get(name) ?? "");
  const result = await attempt<{ jobId: string } | { problem: Problem }>(async () => {
    const actor = await requireOffice();
    // Checked before the GC is added, so a mistake in the form adds no GC. If
    // the save itself fails the GC stays, and trying again uses that one.
    const problem = firstProblem(text);
    if (problem) return { ok: true, value: { problem } };
    let gcId = text("gcId");
    if (gcId === "new") {
      const gc = await addGc(getDb(), actor, text("gcName"));
      if (!gc.ok) return gc;
      gcId = gc.value.id;
    }
    const saved = await save(actor, { name: text("name"), gcId, trade: text("trade") as Trade, timeZone: text("timeZone"), noticeDays: text("noticeDays").trim() ? Number(text("noticeDays")) : null });
    return saved.ok ? { ok: true, value: { jobId: saved.value.id } } : saved;
  });
  if (!result.ok) {
    const already_added = "An earlier try already saved this job. Open it from Jobs to correct it.";
    return { error: explain(result.reason, { already_added }) };
  }
  if ("problem" in result.value) return result.value.problem;
  redirect(`/app/jobs/${result.value.jobId}`);
}

type Problem = { error: string; field: string };

function firstProblem(text: (name: string) => string): Problem | null {
  if (!nameSchema.safeParse(text("name")).success) {
    return { field: "name", error: "Enter a job name, up to 120 characters." };
  }
  if (!text("gcId")) return { field: "gcId", error: "Choose the general contractor, or add a new one." };
  if (text("gcId") === "new" && !nameSchema.safeParse(text("gcName")).success) {
    return { field: "gcName", error: "Enter the general contractor’s name, up to 120 characters." };
  }
  if (!Object.hasOwn(TRADE_LABELS, text("trade"))) return { field: "trade", error: "Choose a trade." };
  const days = text("noticeDays").trim();
  if (days && !(/^\d{1,3}$/.test(days) && Number(days) >= 1 && Number(days) <= 120)) {
    return { field: "noticeDays", error: "Enter a number of days from 1 to 120, or leave it empty." };
  }
  if (!text("timeZone")) return { field: "timeZone", error: "Choose the job’s time zone." };
  return null;
}

export async function correctGc(gcId: string, seen: string, form: FormData): Promise<FormState> {
  const name = String(form.get("gcName") ?? "");
  const result = await attempt(async () => renameGc(getDb(), await requireOffice(), String(gcId), String(seen), name));
  if (!result.ok) {
    const error = explain(result.reason, {
      invalid: "Enter the general contractor’s name, up to 120 characters.",
      in_use: "That name is already on your list. To use it, choose it as the job’s general contractor.",
    });
    return result.reason === "invalid" || result.reason === "in_use" ? { field: "gcName", error } : { error };
  }
  refresh();
  return { done: "Saved." };
}

export async function closeJob(jobId: string, closed: boolean): Promise<FormState> {
  const result = await attempt(async () => setJobClosed(getDb(), await requireOffice(), jobId, closed === true));
  if (!result.ok) return { error: explain(result.reason) };
  refresh();
  return null;
}

export async function invitePerson(form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const actor = await requireOffice();
    const added = await inviteColleague(getDb(), actor, String(form.get("email") ?? ""), ownerEmails());
    return added.ok ? { ok: true, value: invitation(actor.companyName, added.value.email) } : added;
  });
  if (!result.ok) return { error: explain(result.reason, { invalid: "Enter an email address, like name@company.com." }) };
  refresh();
  return { done: "Added. No email was sent, so send them this:", copy: result.value };
}

export async function removePerson(userId: string): Promise<FormState> {
  const result = await attempt(async () => {
    const actor = await requireOffice();
    const removed = await removeColleague(getDb(), actor, userId);
    return removed.ok ? { ok: true, value: actor.userId === userId } : removed;
  });
  if (!result.ok) return { error: explain(result.reason) };
  if (result.value) {
    // Their access is already gone. A session left behind opens nothing.
    await endSession().catch((err) => logFailure("sign-out: session not ended", err));
    redirect("/signin");
  }
  refresh();
  return null;
}
