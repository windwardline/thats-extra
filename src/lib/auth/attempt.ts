import { redirect, unstable_rethrow } from "next/navigation";
import { logFailure } from "@/lib/auth/log";
import type { Failure } from "@/lib/forms";
import type { Result } from "@/lib/office/result";

/**
 * Runs one change for a Server Action. Look the person up inside `change`: the
 * page's own check does not protect an action, which anyone can call. Someone
 * removed since the page loaded goes to sign-in, and a failure is an answer,
 * not a crash, so the form keeps what was typed.
 */
export async function attempt<T>(
  change: () => Promise<Result<T>>,
): Promise<{ ok: true; value: T } | { ok: false; reason: Failure }> {
  try {
    const result = await change();
    if (!result.ok && result.reason === "removed") redirect("/signin");
    return result;
  } catch (err) {
    unstable_rethrow(err);
    logFailure("office: change not made", err);
    return { ok: false, reason: "unavailable" };
  }
}
