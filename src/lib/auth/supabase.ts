import { randomBytes } from "node:crypto";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { authConfig, type AuthConfig } from "@/lib/auth/config";
import { SITE_URL } from "@/lib/site";

// Supabase proves who owns an address and holds the session. It decides nothing
// else, and the browser never talks to it.

const fetchWithTimeout: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(8_000) });

function configured(): AuthConfig {
  const config = authConfig();
  if (!config) throw new Error("sign-in is not configured");
  return config;
}

/** A client for one request. It must not be shared: it holds that session. */
export function sessionClient(cookieMethods: CookieMethodsServer) {
  const { url, publishableKey } = configured();
  return createServerClient(url, publishableKey, {
    cookies: cookieMethods,
    cookieOptions: { httpOnly: true, secure: true, sameSite: "lax", path: "/" },
    global: { fetch: fetchWithTimeout },
  });
}

async function requestClient() {
  const store = await cookies();
  return sessionClient({
    getAll: () => store.getAll(),
    setAll: (changes) => {
      try {
        for (const { name, value, options } of changes) store.set(name, value, options);
      } catch {
        // A page cannot set cookies while it renders. src/proxy.ts has already
        // refreshed the session by then, so there is nothing to keep.
      }
    },
  });
}

/**
 * The address a session proves, or null, renewing the session if it has run
 * out. Throws when Supabase cannot say, or has not said within 5 seconds: its
 * client would keep trying for 25, with someone watching a blank page.
 */
export async function provenEmail(client: Pick<SupabaseClient, "auth">): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("no answer"), { code: "timeout" })), 5_000);
  });
  try {
    const { data, error } = await Promise.race([client.auth.getClaims(), tooLong]);
    if (error?.name === "AuthRetryableFetchError") throw error;
    return data?.claims.email ?? null;
  } finally {
    clearTimeout(timer);
  }
}

export async function sessionEmail(): Promise<string | null> {
  return provenEmail(await requestClient());
}

/** The link itself ignores this. The email's subject reads `ref` off the end. */
export const linkReturn = (ref: string) => `${SITE_URL}/?ref=${ref}`;

/**
 * Emails a link. Public sign-up is off, so the person's sign-in record is made
 * here first. Without it Supabase would refuse, or send a different email.
 */
export async function sendLink(email: string): Promise<void> {
  const { url, publishableKey, secretKey } = configured();
  const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
  const admin = createClient(url, secretKey, { auth, global: { fetch: fetchWithTimeout } });
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error && !["email_exists", "user_already_exists"].includes(created.error.code ?? "")) {
    throw created.error;
  }
  // "implicit" ties the link to nothing on this device, so it opens on another.
  const mailer = createClient(url, publishableKey, {
    auth: { ...auth, flowType: "implicit" },
    global: { fetch: fetchWithTimeout },
  });
  const emailRedirectTo = linkReturn(randomBytes(2).toString("hex"));
  const { error } = await mailer.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo } });
  if (error) throw error;
}

/** Spends the link and starts the session. Null means it worked. */
export async function verifyLink(tokenHash: string): Promise<{ status: number } | null> {
  const client = await requestClient();
  const { error } = await client.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
  return error ? { status: error.status ?? 0 } : null;
}

/** Ends the session on this device. */
export async function endSession(): Promise<void> {
  await (await requestClient()).auth.signOut({ scope: "local" });
}
