import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmSignIn } from "@/lib/auth/confirm";
import { requestSignIn, type SignInDeps } from "@/lib/auth/request";
import { resolveViewer } from "@/lib/auth/viewer";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import { createCompany, setSuspended } from "@/lib/office/companies";
import { inviteFromOwner, removeColleague } from "@/lib/office/people";
import type { OwnerActor } from "@/lib/office/result";

const OWNER = "owner@example.com";
const owner: OwnerActor = { kind: "owner", email: OWNER };
const companyId = randomUUID();

let t: TestDb;
let logged: ReturnType<typeof vi.spyOn>;
let ids: Record<string, string>;

beforeAll(async () => {
  t = await createTestDb();
  await createCompany(t.app, owner, { id: companyId, name: "Test Electric" });
  ids = {};
  for (const name of ["sam", "gone"]) {
    const user = await inviteFromOwner(t.app, owner, companyId, `${name}@acme.com`, [OWNER]);
    if (!user.ok) throw new Error(user.reason);
    ids[name] = user.value.id;
  }
  const actor = { kind: "office" as const, email: "sam@acme.com", userId: ids.sam, companyId };
  await removeColleague(t.app, actor, ids.gone);
}, 60_000);
afterAll(() => t?.close());

beforeEach(async () => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
  await t.admin.transaction((tx) => tx.query("delete from rate_counters"));
});
afterEach(() => logged.mockRestore());

function setup(change: Partial<SignInDeps> = {}) {
  const sent: string[] = [];
  const deps: SignInDeps = {
    db: t.app,
    ownerEmails: [OWNER],
    now: new Date("2027-01-05T12:00:00Z"),
    sendLink: async (email) => void sent.push(email),
    ...change,
  };
  let visitor = 0;
  /** Asks as a new visitor each time unless told otherwise. */
  const ask = async (email: string, ip = `10.0.0.${++visitor}`) => {
    const result = await requestSignIn(deps, { email, ip });
    await result.afterResponse?.();
    return result.answer;
  };
  return { deps, sent, ask };
}

const broken = { transaction: () => Promise.reject(Object.assign(new Error("db.secret-host"), { code: "ECONNREFUSED" })) };

describe("requestSignIn", () => {
  it("answers known and unknown addresses alike, before looking either up", async () => {
    const { deps, sent } = setup();
    const known = await requestSignIn(deps, { email: "sam@acme.com", ip: "10.0.0.1" });
    const unknown = await requestSignIn(deps, { email: "stranger@acme.com", ip: "10.0.0.2" });
    expect(known.answer).toBe("sent");
    expect(unknown.answer).toBe("sent");
    expect(known.afterResponse).toBeTypeOf("function");
    expect(unknown.afterResponse).toBeTypeOf("function");
    expect(sent).toEqual([]);
  });

  it("sends a link to an office user and an owner, and to nobody else", async () => {
    const { sent, ask } = setup();
    for (const email of ["sam@acme.com", OWNER, "gone@acme.com", "stranger@acme.com"]) {
      expect(await ask(email)).toBe("sent");
    }
    expect(sent).toEqual(["sam@acme.com", OWNER]);
  });

  it("treats capitals and spaces as the same address", async () => {
    const { sent, ask } = setup();
    await ask(" Sam@Acme.com ");
    expect(sent).toEqual(["sam@acme.com"]);
  });

  it("refuses something that is not an address", async () => {
    const { sent, ask } = setup();
    expect(await ask("sam")).toBe("invalid");
    expect(sent).toEqual([]);
  });

  it("still sends to an office user of a suspended company", async () => {
    await setSuspended(t.app, owner, companyId, true);
    const { sent, ask } = setup();
    await ask("sam@acme.com");
    expect(sent).toEqual(["sam@acme.com"]);
    await setSuspended(t.app, owner, companyId, false);
  });

  it("limits a visitor's fourth request in 15 minutes for one address, known or not", async () => {
    for (const email of ["sam@acme.com", "stranger@acme.com"]) {
      const { ask } = setup();
      const ip = `10.2.0.${email.length}`;
      const answers = [await ask(email, ip), await ask(email.toUpperCase(), ip), await ask(email, ip), await ask(email, ip)];
      expect(answers, email).toEqual(["sent", "sent", "sent", "limited"]);
    }
  });

  it("does not let a stranger use up someone else's tries", async () => {
    const { sent, ask } = setup();
    for (let i = 0; i < 4; i++) await ask("sam@acme.com", "10.3.0.1");
    sent.length = 0;
    expect(await ask("sam@acme.com", "10.3.0.2")).toBe("sent");
    expect(sent).toEqual(["sam@acme.com"]);
  });

  it("lets one visitor cause at most 10 of the day's sends", async () => {
    const sent: string[] = [];
    for (let i = 0; i < 12; i++) {
      const { deps } = setup({ now: new Date(Date.UTC(2027, 0, 5, 0, i * 15)), sendLink: async (e) => void sent.push(e) });
      await (await requestSignIn(deps, { email: "sam@acme.com", ip: "10.4.0.1" })).afterResponse?.();
    }
    expect(sent).toHaveLength(10);
    expect(logged).toHaveBeenCalledWith("sign-in: one visitor reached the daily send limit");
  });

  it("limits the eleventh request in 15 minutes from one visitor", async () => {
    const { ask } = setup();
    for (let i = 0; i < 10; i++) expect(await ask(`person${i}@acme.com`, "10.1.1.1")).toBe("sent");
    expect(await ask("person10@acme.com", "10.1.1.1")).toBe("limited");
  });

  it("sends one person at most 15 a day, however many visitors ask", async () => {
    const { sent, ask } = setup();
    for (let i = 0; i < 17; i++) expect(await ask("sam@acme.com")).toBe("sent");
    expect(sent).toHaveLength(15);
    await ask(OWNER);
    expect(sent.at(-1)).toBe(OWNER);
    expect(logged).toHaveBeenCalledWith("sign-in: one address reached the daily send limit");
  });

  it("sends at most 30 a day across the app, and logs the first refusal", async () => {
    const sent: string[] = [];
    const three = ["sam@acme.com", OWNER, "second@example.com"];
    for (let i = 0; i < 31; i++) {
      // Each request falls in its own 15 minutes, so only the daily cap applies.
      const now = new Date(Date.UTC(2027, 0, 5, 0, i * 15));
      const { deps } = setup({ now, ownerEmails: three.slice(1), sendLink: async (email) => void sent.push(email) });
      const result = await requestSignIn(deps, { email: three[i % 3], ip: `10.0.0.${i}` });
      expect(result.answer).toBe("sent");
      await result.afterResponse?.();
    }
    expect(sent).toHaveLength(30);
    expect(logged).toHaveBeenCalledWith("sign-in: daily send limit reached");
  });

  it("says sign-in is unavailable when the database is", async () => {
    const { ask } = setup({ db: broken });
    expect(await ask("sam@acme.com")).toBe("unavailable");
    expect(JSON.stringify(logged.mock.calls)).toContain("ECONNREFUSED");
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/secret-host|acme/);
  });

  it("logs a failed send by its code and never by address", async () => {
    const { ask } = setup({
      sendLink: async (email) => {
        throw Object.assign(new Error(`could not mail ${email}`), { code: "over_email_send_rate_limit" });
      },
    });
    expect(await ask("sam@acme.com")).toBe("sent");
    expect(JSON.stringify(logged.mock.calls)).toContain("over_email_send_rate_limit");
    expect(JSON.stringify(logged.mock.calls)).not.toContain("acme");
  });
});

describe("confirmSignIn", () => {
  const TOKEN = "a".repeat(56);

  it("accepts a token the provider accepts", async () => {
    const verify = vi.fn().mockResolvedValue(null);
    expect(await confirmSignIn(verify, TOKEN)).toBe("ok");
    expect(verify).toHaveBeenCalledWith(TOKEN);
  });

  it("says a used or expired link has expired, and a provider fault is a fault", async () => {
    for (const status of [400, 401, 403, 422]) {
      expect(await confirmSignIn(async () => ({ status }), TOKEN), String(status)).toBe("expired");
    }
    for (const status of [0, 429, 500, 503]) {
      expect(await confirmSignIn(async () => ({ status }), TOKEN), String(status)).toBe("unavailable");
    }
    expect(await confirmSignIn(() => Promise.reject(new Error("offline")), TOKEN)).toBe("unavailable");
  });

  it("does not ask the provider about something that is not a token", async () => {
    const verify = vi.fn();
    for (const bad of ["", "short", "<script>", "a".repeat(500)]) {
      expect(await confirmSignIn(verify, bad)).toBe("expired");
    }
    expect(verify).not.toHaveBeenCalled();
  });
});

describe("resolveViewer", () => {
  it("knows an owner in any capitals, an office user, and nobody else", async () => {
    expect(await resolveViewer(t.app, "Owner@Example.com", [OWNER])).toEqual(owner);
    expect(await resolveViewer(t.app, "sam@acme.com", [OWNER])).toEqual({
      kind: "office",
      email: "sam@acme.com",
      userId: ids.sam,
      companyId,
      companyName: "Test Electric",
      suspended: false,
    });
    expect(await resolveViewer(t.app, "gone@acme.com", [OWNER])).toBeNull();
    expect(await resolveViewer(t.app, "stranger@acme.com", [OWNER])).toBeNull();
  });
});
