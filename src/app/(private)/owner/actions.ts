"use server";

import { refresh } from "next/cache";
import { attempt } from "@/lib/auth/attempt";
import { ownerEmails } from "@/lib/auth/config";
import { requireOwner } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { explain, type FormState } from "@/lib/forms";
import { invitation } from "@/lib/office/invitation";
import { createCompany, listCompanies, setSuspended } from "@/lib/office/companies";
import { inviteFromOwner, removeFromOwner } from "@/lib/office/people";

export async function addCompany(form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const actor = await requireOwner();
    return createCompany(getDb(), actor, { id: String(form.get("id")), name: String(form.get("name") ?? "") });
  });
  if (!result.ok) return { error: explain(result.reason, { invalid: "Enter a company name, up to 120 characters." }) };
  refresh();
  return { done: "Company added." };
}

export async function inviteToCompany(companyId: string, form: FormData): Promise<FormState> {
  const result = await attempt(async () => {
    const actor = await requireOwner();
    const added = await inviteFromOwner(getDb(), actor, companyId, String(form.get("email") ?? ""), ownerEmails());
    if (!added.ok) return added;
    const company = (await listCompanies(getDb(), actor)).find((c) => c.id === companyId);
    return { ok: true, value: invitation(company?.name ?? "your company", added.value.email) };
  });
  if (!result.ok) return { error: explain(result.reason, { invalid: "Enter an email address, like name@company.com." }) };
  refresh();
  return { done: "Added. No email was sent, so send them this:", copy: result.value };
}

export async function removeFromCompany(companyId: string, userId: string): Promise<FormState> {
  const result = await attempt(async () =>
    removeFromOwner(getDb(), await requireOwner(), String(companyId), String(userId)),
  );
  if (!result.ok) return { error: explain(result.reason) };
  refresh();
  return null;
}

export async function pauseCompany(companyId: string, paused: boolean): Promise<FormState> {
  const result = await attempt(async () => setSuspended(getDb(), await requireOwner(), companyId, paused === true));
  if (!result.ok) return { error: explain(result.reason) };
  refresh();
  return null;
}
