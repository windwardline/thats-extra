// Shared by the two setup scripts. Secrets never reach the screen, a command's
// arguments or an error message.
import { execFileSync } from "node:child_process";
import { createHash, createHmac, pbkdf2Sync, randomBytes, X509Certificate } from "node:crypto";
import { createInterface } from "node:readline/promises";
import pg from "pg";

const PROJECT_NAME = "That's Extra";

/**
 * What Postgres stores in place of a password. Supabase logs role changes, so
 * the script sends this and the password itself never leaves the machine.
 */
export function scramVerifier(password, salt = randomBytes(16)) {
  const salted = pbkdf2Sync(password, salt, 4096, 32, "sha256");
  const hmac = (text) => createHmac("sha256", salted).update(text).digest();
  const stored = createHash("sha256").update(hmac("Client Key")).digest("base64");
  return `SCRAM-SHA-256$4096:${salt.toString("base64")}$${stored}:${hmac("Server Key").toString("base64")}`;
}

/** Calls an API and names what failed, without repeating what was sent. */
export async function call(deps, token, method, url, body) {
  if (!token) throw new Error("A key is missing. Start the script through wl-secret, as its first lines show.");
  const res = await deps.fetch(url, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`${method} ${new URL(url).pathname} answered ${res.status}. Nothing after this step ran.`);
  return res.json().catch(() => null);
}

/** Refuses any project but this app's: the same key opens the others. */
export async function openProject(ref, deps) {
  if (!/^[a-z]{20}$/.test(ref ?? "")) throw new Error("Give the Supabase project's 20-letter id.");
  const base = `https://api.supabase.com/v1/projects/${ref}`;
  const api = (method, path = "", body) => call(deps, deps.env.SUPABASE_ACCESS_TOKEN, method, base + path, body);
  const project = await api("GET");
  if (project.name !== PROJECT_NAME) throw new Error(`That project is "${project.name}", not "${PROJECT_NAME}".`);
  return api;
}

export async function confirm(deps, question) {
  const answer = await deps.ask(`${question} [y/N] `);
  if (answer.trim().toLowerCase() !== "y") throw new Error("Stopped. Nothing was changed.");
}

const keychain = {
  read(name) {
    try {
      const args = ["find-generic-password", "-a", process.env.USER, "-s", name, "-w"];
      return execFileSync("/usr/bin/security", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch (err) {
      // 44 means there is no such entry. Anything else is a locked Keychain.
      if (err.status === 44) return null;
      throw new Error(`The Keychain could not be read for ${name}.`);
    }
  },
  write(name, value) {
    if (/["\\\s]/.test(value)) throw new Error(`The value for ${name} has a character the Keychain command cannot take.`);
    // Commands on standard input, because arguments are visible to every program.
    execFileSync("/usr/bin/security", ["-i"], {
      input: `add-generic-password -U -a "${process.env.USER}" -s "${name}" -w "${value}"\n`,
      stdio: ["pipe", "ignore", "ignore"],
    });
    if (keychain.read(name) !== value) throw new Error(`The Keychain did not keep ${name}.`);
  },
};

function vercelEnv(name, value) {
  const env = { ...process.env };
  delete env.SUPABASE_ACCESS_TOKEN;
  const args = ["env", "add", name, "production", "--sensitive", "--force", "--confirm-name", name, "--yes"];
  try {
    execFileSync("vercel", args, { input: value, env, stdio: ["pipe", "ignore", "ignore"], timeout: 60_000 });
  } catch {
    throw new Error(`Vercel did not take ${name}. Run "vercel whoami", then this script again.`);
  }
}

function checkCertificate(text) {
  const cert = new X509Certificate(text);
  if (!cert.ca || new Date(cert.validTo) < new Date()) throw new Error("Supabase's root certificate is not usable.");
}

/** Signs in as the app does. The pooler can take a moment to learn a new password. */
async function connect(url, ca) {
  for (let left = 12; ; left--) {
    const client = new pg.Client({ connectionString: url, ssl: { ca, rejectUnauthorized: true }, connectionTimeoutMillis: 8_000 });
    client.on("error", () => {});
    try {
      await client.connect();
      const { rows } = await client.query("select current_user as who, (select count(*)::int from companies) as companies");
      return rows[0];
    } catch (err) {
      if (left === 0) throw new Error(`The app's database login does not work yet (${err.code ?? err.name}). Run this script again.`);
    } finally {
      await client.end().catch(() => {});
    }
    await new Promise((done) => setTimeout(done, 5_000));
  }
}

async function ask(question) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await prompt.question(question);
  } finally {
    prompt.close();
  }
}

/** Runs a script against the real machine. */
export async function main(run) {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const deps = { env: process.env, fetch, keychain, vercelEnv, checkCertificate, connect, ask, wait, log: console.log };
  try {
    await run(process.argv[2], deps);
  } catch (err) {
    console.error(`\n${err.message}`);
    process.exitCode = 1;
  }
}
