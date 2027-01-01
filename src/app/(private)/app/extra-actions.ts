"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { attempt } from "@/lib/auth/attempt";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { draftInputSchema, draftWording, type Draft } from "@/lib/draft";
import { officeMayDraft } from "@/lib/draft-limits";
import { crewUrl, extraProblem, markSender, sent } from "@/lib/extras/actions-support";
import type { NotesInput, Status } from "@/lib/extras/extras-shared";
import { explain, NEW_LINK, type FormState, type SendAnswer } from "@/lib/forms";
import { readDollars } from "@/lib/money";
import { addBilling, strikeBilling, type BillingKind } from "@/lib/office/billing";
import { saveChangeOrder, type Seen } from "@/lib/office/change-orders";
import { getExtra, logExtra, makeCrewLink, markNotice, reviseExtra, saveNotes, sendExtra, voidExtra } from "@/lib/office/extras";
import { getJob } from "@/lib/office/jobs";
import type { Refusal, Result } from "@/lib/office/result";

const words = (form: FormData) => (name: string) => String(form.get(name) ?? "");
/** When the link on the page was made. */
const madeAt = (seen: number | null) => (typeof seen === "number" ? new Date(seen) : null);
const AMOUNT = "Enter an amount in dollars, like 1,250 or 1250.50.";

/** Runs a change, then shows the page as it now is. */
async function changed<T>(
  work: () => Promise<Result<T>>,
  own?: Partial<Record<Refusal, string>>,
): Promise<{ error: string } | null> {
  const result = await attempt(work);
  if (!result.ok) return { error: explain(result.reason, own) };
  refresh();
  return null;
}

export async function logFromOffice(jobId: string, form: FormData): Promise<FormState> {
  const text = words(form);
  const problem = extraProblem(text);
  if (problem) return problem;
  const id = text("id");
  const result = await attempt(async () =>
    logExtra(getDb(), await requireOffice(), String(jobId), id, {
      request: text("request"),
      askedBy: text("askedBy"),
      location: text("location"),
      loggedBy: text("loggedBy"),
      labor: text("labor"),
      material: text("material"),
      started: form.get("started") === "on",
    }),
  );
  if (!result.ok) return { error: explain(result.reason) };
  redirect(`/app/extras/${id}`);
}

export async function getLink(extraId: string, seen: number | null): Promise<SendAnswer> {
  const result = await attempt<SendAnswer>(async () => {
    const actor = await requireOffice();
    const made = await sendExtra(getDb(), actor, String(extraId), madeAt(seen), new Date());
    if (!made.ok) return made;
    const { extra, token } = made.value;
    const job = await getJob(getDb(), actor, extra.jobId);
    await markSender(extra.jobId);
    return { ok: true, value: sent(token, extra, { company: actor.companyName, job: job?.name ?? "" }) };
  });
  if (!result.ok) return { error: explain(result.reason, { changed: NEW_LINK }) };
  refresh();
  return result.value;
}

export async function newCrewLink(jobId: string, seen: number | null): Promise<FormState> {
  const result = await attempt(async () => makeCrewLink(getDb(), await requireOffice(), String(jobId), madeAt(seen)));
  if (!result.ok) return { error: explain(result.reason, { changed: NEW_LINK }) };
  refresh();
  return { done: "Send this to your foreman. Copy it now: it is only shown once.", copy: crewUrl(result.value.token) };
}

export async function correctRequest(extraId: string, seen: number, form: FormData): Promise<FormState> {
  const text = words(form);
  if (!text("request").trim()) return { field: "request", error: "Write what they asked for." };
  if (!text("askedBy").trim()) return { field: "askedBy", error: "Write the name of the person who asked." };
  const input = { request: text("request"), askedBy: text("askedBy"), location: text("location") };
  const result = await attempt(async () => reviseExtra(getDb(), await requireOffice(), String(extraId), Number(seen), input));
  if (!result.ok) return { error: explain(result.reason) };
  redirect(`/app/extras/${extraId}`);
}

export async function changeNotes(extraId: string, seen: NotesInput, form: FormData): Promise<FormState> {
  const text = words(form);
  const input = { labor: text("labor"), material: text("material"), started: form.get("started") === "on" };
  const failed = await changed(async () => saveNotes(getDb(), await requireOffice(), String(extraId), seen, input));
  return failed ?? { done: "Saved." };
}

export async function voidWithReason(
  extraId: string,
  seen: { version: number; status: Status },
  form: FormData,
): Promise<FormState> {
  return changed(async () => voidExtra(getDb(), await requireOffice(), String(extraId), seen, String(form.get("reason") ?? "")), {
    invalid: "Write a reason, up to 500 characters.",
  });
}

export async function setNotice(extraId: string, form: FormData): Promise<FormState> {
  const day = words(form)("day") || "none";
  const result = await attempt(async () => markNotice(getDb(), await requireOffice(), String(extraId), null, day, new Date()));
  if (!result.ok) {
    return result.reason === "invalid" ? { field: "day", error: "Choose a day up to today." } : { error: explain(result.reason) };
  }
  refresh();
  return null;
}

export async function clearNotice(extraId: string, seen: string): Promise<FormState> {
  return changed(async () => markNotice(getDb(), await requireOffice(), String(extraId), String(seen), null, new Date()));
}

export async function addEntry(extraId: string, form: FormData): Promise<FormState> {
  const text = words(form);
  const kind = text("kind") as BillingKind;
  // A rejection has no amount of its own.
  const cents = kind === "rejected" && !text("amount").trim() ? 0 : readDollars(text("amount"));
  if (cents === null) return { field: "amount", error: AMOUNT };
  if (!text("dated")) return { field: "dated", error: "Choose the date." };
  const input = { kind, cents, dated: text("dated"), note: text("note") };
  return changed(async () => addBilling(getDb(), await requireOffice(), String(extraId), text("id"), input));
}

export async function strikeEntry(extraId: string, entryId: string): Promise<FormState> {
  return changed(async () => strikeBilling(getDb(), await requireOffice(), String(extraId), String(entryId)));
}

export async function saveOrder(
  extraId: string,
  seen: Seen,
  form: FormData,
): Promise<FormState> {
  const text = words(form);
  const cents = text("amount").trim() ? readDollars(text("amount")) : null;
  if (text("amount").trim() && cents === null) return { field: "amount", error: AMOUNT };
  if (!text("title").trim()) return { field: "title", error: "Give it a title." };
  if (!text("scope").trim()) return { field: "scope", error: "Describe the work." };
  const input = {
    title: text("title"),
    scope: text("scope"),
    labor: text("labor"),
    material: text("material"),
    schedule: text("schedule"),
    cents,
  };
  const failed = await changed(async () => saveChangeOrder(getDb(), await requireOffice(), String(extraId), seen, input), {
    invalid: "Something is too long. Shorten it, then save again.",
  });
  return failed ?? { done: "Saved." };
}

export async function writeWording(extraId: string): Promise<Draft | { error: string }> {
  const result = await attempt<Draft | { error: string }>(async () => {
    const actor = await requireOffice();
    if (actor.suspended) return { ok: false, reason: "suspended" };
    const db = getDb();
    const found = await getExtra(db, actor, String(extraId));
    const job = found && (await getJob(db, actor, found.extra.jobId));
    if (!found || !job) return { ok: false, reason: "not_found" };
    const { request, location } = found.extra;
    const input = draftInputSchema.safeParse({ trade: job.trade, request, location });
    if (!input.success) return { ok: false, reason: "invalid" };
    const allowAi = () => officeMayDraft(db, actor.companyId, new Date());
    return { ok: true, value: await draftWording(input.data, { allowAi }) };
  });
  return result.ok ? result.value : { error: explain(result.reason) };
}
