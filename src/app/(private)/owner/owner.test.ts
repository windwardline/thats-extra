import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addCompany, correctCompany, inviteToCompany, pauseCompany, removeFromCompany } from "@/app/(private)/owner/actions";
import OwnerPage from "@/app/(private)/owner/page";
import { attempt } from "@/lib/auth/attempt";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import type { Db } from "@/lib/db/types";
import { createCompany } from "@/lib/office/companies";
import { addGc } from "@/lib/office/gcs";
import { addJob } from "@/lib/office/jobs";
import { inviteFromOwner, listPeople } from "@/lib/office/people";
import { refuse, type OfficeActor, type OwnerActor } from "@/lib/office/result";

const at = vi.hoisted(() => ({ email: null as string | null, db: undefined as unknown }));
vi.mock("@/lib/auth/supabase", () => ({ sessionEmail: async () => at.email, endSession: vi.fn() }));
vi.mock("@/lib/db/client", async (original) => ({
  ...(await original<typeof import("@/lib/db/client")>()),
  getDb: () => at.db,
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const OWNER = "owner@example.com";
const owner: OwnerActor = { kind: "owner", email: OWNER };
const companyId = randomUUID();
let t: TestDb;
let samId: string;

beforeAll(async () => {
  for (const name of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "DATABASE_URL"]) {
    vi.stubEnv(name, "test");
  }
  vi.stubEnv("OWNER_EMAILS", OWNER);
  t = await createTestDb();
  await createCompany(t.app, owner, { id: companyId, name: "Test Electric" });
  const user = await inviteFromOwner(t.app, owner, companyId, "sam@acme.com", [OWNER]);
  if (!user.ok) throw new Error(user.reason);
  samId = user.value.id;
  const sam: OfficeActor = { kind: "office", email: "sam@acme.com", userId: user.value.id, companyId };
  const gc = await addGc(t.app, sam, "Secret GC");
  if (!gc.ok) throw new Error(gc.reason);
  const input = { name: "Secret Job", gcId: gc.value.id, trade: "hvac" as const, timeZone: "America/New_York", noticeDays: null };
  await addJob(t.app, sam, randomUUID(), input);
}, 60_000);
afterAll(async () => {
  vi.unstubAllEnvs();
  await t?.close();
});
beforeEach(() => {
  at.email = OWNER;
  at.db = t.app;
});

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};
const written = () =>
  t.admin.transaction((tx) => tx.query("select (select count(*) from companies) c, (select count(*) from office_users) u, (select count(*) from events) e"));
/** Where a page or action sent the visitor. */
const sentTo = (work: Promise<unknown>) =>
  work.then(
    () => "stayed",
    (err: { digest?: string }) => err.digest?.split(";")[2] ?? err,
  );

describe("the owner page", () => {
  it("lists companies with their office users and status, and no job or GC names", async () => {
    const html = renderToStaticMarkup(await OwnerPage());
    expect(html).toContain("Test Electric");
    expect(html).toContain("sam@acme.com");
    expect(html).toContain("Active");
    expect(html).not.toContain("Secret");
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
  });

  it("asks before pausing a company", async () => {
    const html = renderToStaticMarkup(await OwnerPage());
    const dialog = html.match(/<dialog.*?<\/dialog>/)?.[0];
    expect(dialog).toContain("Pause Test Electric?");
    expect(dialog).toContain("They can read their records but not add to them.");
  });

  it("refuses an office user and a signed-out visitor, and writes nothing", async () => {
    const before = await written();
    for (const [email, address] of [["sam@acme.com", "/app"], [null, "/signin"]] as const) {
      at.email = email;
      expect(await sentTo(OwnerPage())).toBe(address);
      expect(await sentTo(addCompany(form({ id: randomUUID(), name: "Mine" })))).toBe(address);
      expect(await sentTo(inviteToCompany(companyId, form({ email: "x@acme.com" })))).toBe(address);
      expect(await sentTo(pauseCompany(companyId, true))).toBe(address);
      expect(await sentTo(correctCompany(companyId, "Test Electric", form({ name: "Mine" })))).toBe(address);
      expect(await sentTo(removeFromCompany(companyId, samId))).toBe(address);
    }
    expect(await written()).toEqual(before);
  });

  it("corrects a company's name", async () => {
    const id = randomUUID();
    await createCompany(t.app, owner, { id, name: "Smal Air" });
    expect(await correctCompany(id, "Smal Air", form({ name: "" }))).toMatchObject({ field: "name" });
    expect(await correctCompany(id, "Smal Air", form({ name: "Small Air" }))).toEqual({ done: "Saved." });
    expect(renderToStaticMarkup(await OwnerPage())).toContain("Small Air");
  });

  it("asks before removing someone, and the removal takes effect at once", async () => {
    const id = randomUUID();
    await createCompany(t.app, owner, { id, name: "Small Electric" });
    const only = await inviteFromOwner(t.app, owner, id, "only@small.com", [OWNER]);
    if (!only.ok) throw new Error(only.reason);
    const html = renderToStaticMarkup(await OwnerPage());
    expect(html).toContain('aria-label="Remove only@small.com"');
    expect(html).toContain("Remove only@small.com?");
    expect(html).toContain("Nobody else at Small Electric has access.");
    expect(await removeFromCompany(id, only.value.id)).toBeNull();
    expect(renderToStaticMarkup(await OwnerPage())).not.toContain("only@small.com");
    at.email = "only@small.com";
    expect(await sentTo(OwnerPage())).toBe("/signin");
    at.email = OWNER;
    expect(await removeFromCompany(id, only.value.id)).toEqual({ error: "That’s no longer here. Reload the page." });
    const people = await listPeople(t.app, { kind: "office", email: "", userId: samId, companyId });
    expect(people.map((p) => p.id)).toContain(samId);
  });

  it("sends someone removed since the page loaded to sign in", async () => {
    expect(await sentTo(attempt(async () => refuse("removed")))).toBe("/signin");
  });

  it("answers an invitation with the message to copy", async () => {
    vi.stubEnv("VERCEL_URL", "wrong.example.com");
    expect(await inviteToCompany(companyId, form({ email: " Pat@Acme.com " }))).toEqual({
      done: "Added. No email was sent, so send them this:",
      copy: "You have access to That’s Extra for Test Electric. Sign in at https://thats-extra.windwardline.com/signin with pat@acme.com.",
    });
    expect(await inviteToCompany(companyId, form({ email: "pat@acme.com" }))).toMatchObject({ copy: expect.any(String) });
    expect(await inviteToCompany(companyId, form({ email: OWNER }))).toEqual({
      error: "That address can’t be added. It’s already in use.",
    });
  });

  it("says so when the database is down, and keeps its details out of the log", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    at.db = { transaction: () => Promise.reject(new Error("secret-host sam@acme.com")) } satisfies Db;
    expect(await addCompany(form({ id: randomUUID(), name: "Acme" }))).toEqual({
      error: "That didn’t save. Try again in a few minutes.",
    });
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/secret-host|acme/);
    logged.mockRestore();
  });
});
