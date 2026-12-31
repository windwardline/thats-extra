import { normalizeEmail } from "@/lib/office/people";

export type AuthConfig = { url: string; publishableKey: string; secretKey: string };

/** Null in previews and local builds, where sign-in is switched off. */
export function authConfig(): AuthConfig | null {
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !publishableKey || !secretKey || !process.env.DATABASE_URL) return null;
  return { url, publishableKey, secretKey };
}

/** The people who run the site, from OWNER_EMAILS, separated by commas. */
export function ownerEmails(): string[] {
  return (process.env.OWNER_EMAILS ?? "")
    .split(",")
    .map(normalizeEmail)
    .filter((email) => email !== null);
}
