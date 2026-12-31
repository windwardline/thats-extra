import { logFailure } from "@/lib/auth/log";

export type ConfirmAnswer = "ok" | "expired" | "unavailable";

/**
 * Uses up a sign-in link. `verify` answers null on success, or the provider's
 * HTTP status: a refusal means the link is spent, anything else is a fault.
 */
export async function confirmSignIn(
  verify: (tokenHash: string) => Promise<{ status: number } | null>,
  tokenHash: string,
): Promise<ConfirmAnswer> {
  if (!/^[\w-]{16,200}$/.test(tokenHash)) return "expired";
  try {
    const failure = await verify(tokenHash);
    if (!failure) return "ok";
    if (failure.status >= 400 && failure.status < 500 && failure.status !== 429) return "expired";
    logFailure("sign-in: link not checked", failure);
  } catch (err) {
    logFailure("sign-in: link not checked", err);
  }
  return "unavailable";
}
