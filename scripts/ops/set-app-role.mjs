// Gives the app its database login and sends the production variables to Vercel.
// Safe to run again: it uses the stored password. To replace the password,
// delete the Keychain entry first.
//
//   wl-secret supabase-access-token=SUPABASE_ACCESS_TOKEN -- node scripts/ops/set-app-role.mjs <project id>
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { confirm, main, openProject, scramVerifier } from "./lib.mjs";

const CERTIFICATE = "https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt";
const DATABASE_ENTRY = "supabase-db-thats-extra-app";
const SECRET_ENTRY = "supabase-secret-thats-extra";

export async function setAppRole(ref, deps) {
  const api = await openProject(ref, deps);
  const poolers = await api("GET", "/config/database/pooler");
  const host = poolers.find((p) => p.database_type === "PRIMARY")?.db_host;
  if (!host?.endsWith(".pooler.supabase.com")) throw new Error("Supabase did not name the shared pooler.");
  const keys = await api("GET", "/api-keys?reveal=true");
  const key = (type) => keys.find((k) => k.type === type)?.api_key;
  const publishable = key("publishable");
  const secret = key("secret");
  if (!publishable || !secret) throw new Error("The project has no publishable key or no secret key. Make them in its API settings.");
  const res = await deps.fetch(CERTIFICATE, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Supabase's root certificate could not be fetched (${res.status}).`);
  const ca = await res.text();
  deps.checkCertificate(ca);

  deps.log("This will, for That's Extra only:");
  deps.log("  1. save the app's database login and secret key to your Keychain");
  deps.log("  2. let app_server sign in to the database, and turn the Data API off");
  deps.log("  3. check that login, then set six production variables in Vercel");
  await confirm(deps, "Go ahead?");
  const owner = (await deps.ask("The email address you will sign in with: ")).trim().toLowerCase();
  if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(owner)) throw new Error("That is not an email address. Nothing was changed.");

  // The Keychain first, so a failure later never loses the only copy.
  const stored = deps.keychain.read(DATABASE_ENTRY);
  const password = stored ? new URL(stored).password : randomBytes(32).toString("base64url");
  const url = `postgresql://app_server.${ref}:${password}@${host}:6543/postgres`;
  deps.keychain.write(DATABASE_ENTRY, url);
  deps.keychain.write(SECRET_ENTRY, secret);
  deps.log("Saved to the Keychain.");

  await api("POST", "/database/query", { query: `alter role app_server with login password '${scramVerifier(password)}'` });
  await api("PATCH", "/postgrest", { db_schema: "" });
  if ((await api("GET", "/postgrest")).db_schema !== "") throw new Error("The Data API is still on. Turn it off in the dashboard.");
  deps.log("Data API off.");

  const seen = await deps.connect(url, ca);
  if (seen.who !== "app_server" || seen.companies !== 0) throw new Error("The app's login sees more than it should. Vercel was not changed.");
  deps.log("Database login works, and sees no company until one is named.");

  const variables = {
    DATABASE_URL: url,
    DATABASE_CA_CERT: ca,
    SUPABASE_URL: `https://${ref}.supabase.co`,
    SUPABASE_PUBLISHABLE_KEY: publishable,
    SUPABASE_SECRET_KEY: secret,
    OWNER_EMAILS: owner,
  };
  for (const [name, value] of Object.entries(variables)) {
    deps.vercelEnv(name, value);
    deps.log(`Vercel has ${name}.`);
  }
  deps.log("\nDone. The live site changes at its next deployment.");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main(setAppRole);
