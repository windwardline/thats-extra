import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requestLink } from "@/app/(private)/signin/actions";
import SignInPage from "@/app/(private)/signin/page";
import { sendLink, sessionEmail, verifyLink } from "@/lib/auth/supabase";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import type { Db } from "@/lib/db/types";
import { proxy } from "@/proxy";

// The real Supabase client runs here against a pretend Supabase. The other
// sign-in tests pass these parts in, so only this file sees them joined up.

type Cookie = { name: string; value: string; options?: Record<string, unknown> };
const at = vi.hoisted(() => ({
  cookies: [] as { name: string; value: string }[],
  set: [] as { name: string; value: string; options?: Record<string, unknown> }[],
  headers: {} as Record<string, string>,
  later: [] as (() => Promise<void>)[],
  db: null as unknown,
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(at.headers),
  cookies: async () => ({
    getAll: () => at.cookies,
    set: (name: string, value: string, options: Record<string, unknown>) => void at.set.push({ name, value, options }),
  }),
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (work: () => Promise<void>) => void at.later.push(work),
}));
vi.mock("@/lib/db/client", async (original) => ({
  ...(await original<typeof import("@/lib/db/client")>()),
  getDb: () => at.db,
}));

const OWNER = "owner@example.com";
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const user = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", email: OWNER };

function session(secondsLeft: number) {
  const exp = Math.floor(Date.now() / 1000) + secondsLeft;
  const claims = { sub: user.id, email: OWNER, exp, iat: exp - 3600, aud: "authenticated", role: "authenticated" };
  return {
    access_token: `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}.${encode("signature")}`,
    refresh_token: "refresh-me",
    token_type: "bearer",
    expires_in: secondsLeft,
    expires_at: exp,
    user,
  };
}
const cookieFor = (secondsLeft: number) => ({
  name: "sb-abc-auth-token",
  value: `base64-${encode(session(secondsLeft))}`,
});

let answer: (path: string) => Response;
let asked: { path: string; returnTo: string | null; body: Record<string, unknown> }[];
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);
afterAll(() => t?.close());

beforeEach(async () => {
  vi.stubEnv("SUPABASE_URL", "https://abc.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "publishable");
  vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
  vi.stubEnv("DATABASE_URL", "stand-in");
  vi.stubEnv("OWNER_EMAILS", OWNER);
  Object.assign(at, { cookies: [], set: [], headers: {}, later: [], db: t.app });
  asked = [];
  answer = () => Response.json({});
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const { pathname: path, searchParams } = new URL(input instanceof Request ? input.url : input);
    asked.push({ path, returnTo: searchParams.get("redirect_to"), body: init?.body ? JSON.parse(String(init.body)) : {} });
    return answer(path);
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  await t.admin.transaction((tx) => tx.query("delete from rate_counters"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const safe = expect.objectContaining({ httpOnly: true, secure: true, sameSite: "lax" });
const form = (email: string) => {
  const data = new FormData();
  data.set("email", email);
  return data;
};
/** What a promise that should fail does within `ms` of pretend time. */
async function outcomeWithin(ms: number, work: () => Promise<unknown>) {
  vi.useFakeTimers();
  let outcome = "still waiting";
  void work().then(
    () => (outcome = "answered"),
    () => (outcome = "failed"),
  );
  await vi.advanceTimersByTimeAsync(ms);
  return outcome;
}

describe("asking for a link", () => {
  it("answers before anything is sent, so the wait shows nothing", async () => {
    at.headers = { "x-real-ip": "10.0.0.1" };
    expect(await requestLink(form(OWNER))).toBe("sent");
    expect(asked).toEqual([]);
    for (const work of at.later) await work();
    expect(asked.map((a) => a.path)).toEqual(["/auth/v1/admin/users", "/auth/v1/otp"]);
  });

  it("counts by the address Vercel reports, not one the visitor can write", async () => {
    const answers = [];
    for (let i = 0; i < 11; i++) {
      at.headers = { "x-real-ip": "10.0.0.2", "x-forwarded-for": `1.1.1.${i}` };
      answers.push(await requestLink(form(`person${i}@example.com`)));
    }
    expect(new Set(answers.slice(0, 10))).toEqual(new Set(["sent"]));
    expect(answers[10]).not.toBe("sent");
  });

  it("ties the link to no device, and never signs a stranger up", async () => {
    await sendLink(OWNER);
    const { body } = asked[1];
    expect(body).toMatchObject({ email: OWNER, create_user: false });
    expect(body.code_challenge ?? null).toBeNull();
  });

  it("sends a new reference with each link, for the subject", async () => {
    await sendLink(OWNER);
    await sendLink(OWNER);
    const [first, second] = [asked[1].returnTo, asked[3].returnTo];
    for (const sent of [first, second]) {
      expect(sent).toMatch(/^https:\/\/thats-extra\.windwardline\.com\/\?ref=[0-9a-f]{4}$/);
    }
    expect(first).not.toBe(second);
  });
});

describe("the session", () => {
  it("is kept in a cookie no script can read", async () => {
    answer = () => Response.json(session(3600));
    expect(await verifyLink("a-token-hash")).toBeNull();
    const kept = at.set.filter((c: Cookie) => c.value);
    expect(kept.length).toBeGreaterThan(0);
    for (const cookie of kept) expect(cookie.options).toEqual(safe);
  });

  it("proves an address while Supabase vouches for it", async () => {
    at.cookies = [cookieFor(3600)];
    answer = () => Response.json(user);
    expect(await sessionEmail()).toBe(OWNER);
  });

  it("is unknown, not signed out, when Supabase cannot say", async () => {
    at.cookies = [cookieFor(3600)];
    answer = () => new Response("{}", { status: 503 });
    await expect(sessionEmail()).rejects.toThrow();
  });

  it("stops waiting after 5 seconds when renewing it fails", async () => {
    at.cookies = [cookieFor(-60)];
    answer = () => new Response("{}", { status: 503 });
    expect(await outcomeWithin(5_000, sessionEmail)).toBe("failed");
  });
});

describe("the proxy", () => {
  const visit = (secondsLeft: number) => {
    const { name, value } = cookieFor(secondsLeft);
    return new NextRequest("https://thats-extra.windwardline.com/app", { headers: { cookie: `${name}=${value}` } });
  };

  it("renews a session that has run out, and keeps the cookie safe", async () => {
    answer = () => Response.json(session(3600));
    const response = await proxy(visit(-60));
    expect(asked[0].path).toBe("/auth/v1/token");
    const kept = response.headers.getSetCookie().filter((c) => !/=;/.test(c));
    expect(kept.length).toBeGreaterThan(0);
    for (const cookie of kept) expect(cookie).toMatch(/Secure.*HttpOnly|HttpOnly.*Secure/i);
  });

  it("lets the page through after 5 seconds when renewing fails", async () => {
    answer = () => new Response("{}", { status: 503 });
    expect(await outcomeWithin(5_000, () => proxy(visit(-60)))).toBe("answered");
  });
});

describe("the sign-in page", () => {
  it("says so when the database cannot be reached", async () => {
    vi.stubEnv("OWNER_EMAILS", "");
    at.cookies = [cookieFor(3600)];
    answer = () => Response.json(user);
    const down: Db = { transaction: () => Promise.reject(new Error("down")) };
    at.db = down;
    const html = renderToStaticMarkup(await SignInPage());
    expect(html).toContain("working right now");
    expect(html).not.toContain("<form");
  });
});
