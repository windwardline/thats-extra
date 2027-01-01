import { createHash, createHmac, pbkdf2Sync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { scramVerifier } from "../../scripts/ops/lib.mjs";
import { setAppRole } from "../../scripts/ops/set-app-role.mjs";
import { authSettings, setAuthConfig } from "../../scripts/ops/set-auth-config.mjs";
import { linkReturn } from "@/lib/auth/supabase";
import { SITE_URL } from "@/lib/site";

const REF = "abcdefghijklmnopqrst";
type Call = { method: string; url: string; body: Record<string, unknown> | undefined; auth: string };

/** Everything the scripts touch, replaced by memory. */
function machine(options: { answer?: string; name?: string; keychain?: Record<string, string> } = {}) {
  const calls: Call[] = [];
  const printed: string[] = [];
  const order: string[] = [];
  const keychain = new Map(Object.entries(options.keychain ?? {}));
  const vercel = new Map<string, string>();
  let auth: Record<string, unknown> = { disable_signup: false, mailer_otp_exp: 3600 };
  let dataApi = "public";
  const connected: string[] = [];
  const answers: Record<string, () => unknown> = {
    [`GET /v1/projects/${REF}`]: () => ({ name: options.name ?? "That's Extra", status: "ACTIVE_HEALTHY" }),
    [`GET /v1/projects/${REF}/config/database/pooler`]: () => [
      { database_type: "PRIMARY", db_host: "aws-1-us-east-1.pooler.supabase.com" },
    ],
    [`GET /v1/projects/${REF}/api-keys`]: () => [
      { type: "legacy", name: "service_role", api_key: "legacy-service" },
      { type: "publishable", name: "default", api_key: "sb_publishable_x" },
      { type: "secret", name: "default", api_key: "sb_secret_x" },
    ],
    [`GET /v1/projects/${REF}/postgrest`]: () => ({ db_schema: dataApi }),
    [`GET /v1/projects/${REF}/config/auth`]: () => auth,
    "POST /api-keys": () => ({ id: "1", token: "re_new" }),
    "GET /domains": () => ({ data: [{ id: "dom", name: "windwardline.com", status: "verified" }] }),
  };
  const deps = {
    env: { SUPABASE_ACCESS_TOKEN: "sbp_token", RESEND_API_KEY: "re_master" },
    fetch: async (input: string, init: RequestInit = {}) => {
      const url = new URL(input);
      const method = init.method ?? "GET";
      if (url.pathname.endsWith(".crt")) return new Response("CERT");
      const body = init.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, url: input, body, auth: new Headers(init.headers).get("authorization") ?? "" });
      order.push(`${method} ${url.pathname}`);
      if (method === "PATCH" && url.pathname.endsWith("/postgrest")) dataApi = body.db_schema;
      if (method === "PATCH" && url.pathname.endsWith("/config/auth")) auth = { ...auth, ...body };
      return Response.json(answers[`${method} ${url.pathname}`]?.() ?? []);
    },
    keychain: {
      read: (name: string) => keychain.get(name) ?? null,
      write: (name: string, value: string) => {
        order.push(`keychain ${name}`);
        keychain.set(name, value);
      },
    },
    vercelEnv: (name: string, value: string) => void vercel.set(name, value),
    checkCertificate: () => {},
    connect: async (url: string) => {
      connected.push(url);
      return { who: "app_server", companies: 0 };
    },
    ask: async (question: string) => (question.includes("address") ? "Owner@Example.com" : (options.answer ?? "y")),
    log: (line: string) => void printed.push(line),
  };
  return { deps, calls, printed, order, keychain, vercel, connected, auth: () => auth, dataApi: () => dataApi };
}

describe("scramVerifier", () => {
  it("matches the worked example in RFC 7677", () => {
    const verifier = scramVerifier("pencil", Buffer.from("W22ZaJ0SNY7soEsUEjb6gQ==", "base64"));
    const [, stored, server] = verifier.split("$")[2].match(/^(.+):(.+)$/)!;
    const message =
      "n=user,r=rOprNGfwEbeRWgbNEkqO,r=rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0," +
      "s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096,c=biws,r=rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0";
    expect(createHmac("sha256", Buffer.from(server, "base64")).update(message).digest("base64")).toBe(
      "6rriTRBi23WpRR/wtup+mMhUZUn/dB5nLTJRsjl95G4=",
    );
    const salted = pbkdf2Sync("pencil", Buffer.from("W22ZaJ0SNY7soEsUEjb6gQ==", "base64"), 4096, 32, "sha256");
    const client = createHmac("sha256", salted).update("Client Key").digest();
    expect(stored).toBe(createHash("sha256").update(client).digest("base64"));
  });
});

describe("set-app-role", () => {
  it("stores the password before the database changes, and proves the login", async () => {
    const m = machine();
    await setAppRole(REF, m.deps);
    const url = new URL(m.keychain.get("supabase-db-thats-extra-app")!);
    expect(url.username).toBe(`app_server.${REF}`);
    expect(url.host).toBe("aws-1-us-east-1.pooler.supabase.com:6543");
    expect(url.password).toMatch(/^[\w-]{43}$/);
    expect(m.order.indexOf("keychain supabase-db-thats-extra-app")).toBeLessThan(
      m.order.indexOf(`POST /v1/projects/${REF}/database/query`),
    );
    expect(m.connected).toEqual([url.href]);
    expect(Object.fromEntries(m.vercel)).toEqual({
      DATABASE_URL: url.href,
      DATABASE_CA_CERT: "CERT",
      SUPABASE_URL: `https://${REF}.supabase.co`,
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      SUPABASE_SECRET_KEY: "sb_secret_x",
      OWNER_EMAILS: "owner@example.com",
    });
    expect(m.keychain.get("supabase-secret-thats-extra")).toBe("sb_secret_x");
    expect(m.dataApi()).toBe("");
  });

  it("never sends or prints the password itself", async () => {
    const m = machine();
    await setAppRole(REF, m.deps);
    const password = new URL(m.keychain.get("supabase-db-thats-extra-app")!).password;
    expect(JSON.stringify(m.calls)).not.toContain(password);
    expect(m.printed.join("\n")).not.toMatch(new RegExp("sb_secret|sbp_|SCRAM|postgresql:"));
    expect(m.printed.join("\n")).not.toContain(password);
  });

  it("uses the stored password again on a second run", async () => {
    const m = machine();
    await setAppRole(REF, m.deps);
    const first = m.keychain.get("supabase-db-thats-extra-app");
    await setAppRole(REF, m.deps);
    expect(m.keychain.get("supabase-db-thats-extra-app")).toBe(first);
  });

  it("sends nothing to Vercel when the login does not work", async () => {
    const m = machine();
    const deps = { ...m.deps, connect: async () => Promise.reject(new Error("no")) };
    await expect(setAppRole(REF, deps)).rejects.toThrow();
    expect(m.vercel.size).toBe(0);
  });
});

describe.each([
  ["set-app-role", setAppRole],
  ["set-auth-config", setAuthConfig],
])("%s", (_name, run) => {
  it.each([
    ["the project is another one", { name: "LevelFlow Cloud" }],
    ["the answer is not yes", { answer: "" }],
  ])("changes nothing when %s", async (_case, options) => {
    const m = machine(options);
    await expect(run(REF, m.deps)).rejects.toThrow();
    expect(m.calls.filter((c) => c.method !== "GET")).toEqual([]);
    expect(m.keychain.size + m.vercel.size).toBe(0);
  });
});

describe("set-auth-config", () => {
  it("closes sign-up, limits the link to 15 minutes and sends the whole mail block at once", async () => {
    const m = machine();
    await setAuthConfig(REF, m.deps);
    const patches = m.calls.filter((c) => c.method === "PATCH");
    expect(patches).toHaveLength(1);
    expect(patches[0].body).toMatchObject({
      disable_signup: true,
      external_anonymous_users_enabled: false,
      mailer_otp_exp: 900,
      site_url: SITE_URL,
      smtp_host: "smtp.resend.com",
      smtp_port: "465",
      smtp_user: "resend",
      smtp_pass: "re_new",
      smtp_admin_email: "login@windwardline.com",
      smtp_sender_name: "That's Extra",
    });
    expect(m.keychain.get("resend-thats-extra-smtp")).toBe("re_new");
    expect(m.printed.join("\n")).not.toContain("re_");
  });

  it("asks Resend for a key that can only send, and only from this domain", async () => {
    const m = machine();
    await setAuthConfig(REF, m.deps);
    const made = m.calls.find((c) => c.method === "POST")!;
    expect(made.url).toBe("https://api.resend.com/api-keys");
    expect(made.body).toEqual({ name: "resend-thats-extra-smtp", permission: "sending_access", domain_id: "dom" });
    expect(made.auth).toBe("Bearer re_master");
  });

  it("uses the stored mail key on a second run", async () => {
    const m = machine({ keychain: { "resend-thats-extra-smtp": "re_old" } });
    await setAuthConfig(REF, m.deps);
    expect(m.calls.some((c) => c.url.includes("resend.com"))).toBe(false);
    expect(m.auth().smtp_pass).toBe("re_old");
  });

  it("emails a link the confirm page can read, in colours that survive dark mode", () => {
    const body = authSettings("k").mailer_templates_magic_link_content;
    expect(body).toContain('href="{{ .SiteURL }}/signin/confirm#{{ .TokenHash }}"');
    expect(body).not.toContain("ConfirmationURL");
    expect(body).toContain("Sign in to That&#39;s Extra");
    expect(body).toContain("expires in 15 minutes");
    for (const part of ["color-scheme:light", 'bgcolor="#ffffff"', 'bgcolor="#f5a524"', "color:#0b0e13", "color:#555555"]) {
      expect(body).toContain(part);
    }
  });

  it("gives each email its own subject, so Gmail does not fold the button away", () => {
    const subject = authSettings("k").mailer_subjects_magic_link;
    const at = linkReturn("7f3a").length - 4;
    expect(subject).toBe(
      `Your That's Extra sign-in link{{ if eq (len .RedirectTo) ${at + 4} }} ({{ slice .RedirectTo ${at} }}){{ end }}`,
    );
    // Supabase makes the hash from the address and a six-digit code, so even four
    // characters of it in a subject would leave about 15 codes to try.
    expect(subject).not.toContain("Token");
  });

  it("fails when Supabase did not keep a setting", async () => {
    const m = machine();
    const fetch = async (input: string, init: RequestInit = {}) =>
      init.method === "PATCH" ? Response.json({}) : m.deps.fetch(input, init);
    await expect(setAuthConfig(REF, { ...m.deps, fetch, wait: async () => {} })).rejects.toThrow(/disable_signup/);
  });
});
