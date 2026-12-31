"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { authConfig, ownerEmails } from "@/lib/auth/config";
import { confirmSignIn, type ConfirmAnswer } from "@/lib/auth/confirm";
import { logFailure } from "@/lib/auth/log";
import { requestSignIn, type SignInAnswer } from "@/lib/auth/request";
import { sendLink, verifyLink } from "@/lib/auth/supabase";
import { getDb } from "@/lib/db/client";

export type RequestState = { answer: SignInAnswer; email: string } | null;

export async function requestLink(_: RequestState, form: FormData): Promise<RequestState> {
  const email = String(form.get("email") ?? "").slice(0, 320);
  if (!authConfig()) return { answer: "unavailable", email };
  // Vercel sets x-real-ip itself, so a visitor cannot choose it.
  const ip = (await headers()).get("x-real-ip") ?? "unknown";
  try {
    const deps = { db: getDb(), ownerEmails: ownerEmails(), now: new Date(), sendLink };
    const { answer, afterResponse } = await requestSignIn(deps, { email, ip });
    if (afterResponse) after(afterResponse);
    return { answer, email };
  } catch (err) {
    logFailure("sign-in: request failed", err);
    return { answer: "unavailable", email };
  }
}

export async function confirmLink(tokenHash: string): Promise<ConfirmAnswer> {
  if (!authConfig()) return "unavailable";
  const answer = await confirmSignIn(verifyLink, String(tokenHash));
  // /app sends an owner on to /owner.
  if (answer === "ok") redirect("/app");
  return answer;
}
