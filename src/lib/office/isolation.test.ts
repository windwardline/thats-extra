import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import * as companies from "@/lib/office/companies";
import * as billing from "@/lib/office/billing";
import * as changeOrders from "@/lib/office/change-orders";
import * as extras from "@/lib/office/extras";
import * as gcs from "@/lib/office/gcs";
import * as jobs from "@/lib/office/jobs";
import * as people from "@/lib/office/people";
import type { Extra } from "@/lib/extras/extras";
import type { OfficeActor, OwnerActor } from "@/lib/office/result";

// Company A tries every office function with company B's ids. The list of
// functions comes from the folder, so a new one fails here until it has a case.

const NOT_FOR_OFFICES = [
  "describe", // these touch no records themselves
  "totals",
  "billingStatus",
  "toCsv",
  "isOutOfDate",
  "normalizeEmail",
  "invitation",
  "zoneLabel",
  "ok",
  "refuse",
  "officeWrite",
  "addEvent", // runs only inside a change made by one of the others
  "listCompanies", // these six take an OwnerActor
  "createCompany",
  "setSuspended",
  "renameCompany",
  "inviteFromOwner",
  "removeFromOwner",
];

const owner: OwnerActor = { kind: "owner", email: "owner@example.com" };
const refused = { ok: false, reason: "not_found" };

type Side = { actor: OfficeActor; gc: gcs.Gc; job: jobs.Job; extra: Extra; entryId: string };
let t: TestDb;
let a: Side;
let b: Side;

const logged = (by: string) => ({
  request: `Asked of ${by}`, askedBy: by, location: "", loggedBy: by, labor: "", material: "", started: false,
});
const entry = { kind: "submitted" as const, cents: 5, dated: "2027-01-02", note: "" };
const order = { title: "Order", scope: "Work", labor: "", material: "", schedule: "", cents: null };

async function side(name: string): Promise<Side> {
  const companyId = randomUUID();
  await companies.createCompany(t.app, owner, { id: companyId, name });
  const email = `${name.toLowerCase()}@example.com`;
  const user = await people.inviteFromOwner(t.app, owner, companyId, email, []);
  if (!user.ok) throw new Error(user.reason);
  const actor: OfficeActor = { kind: "office", email, userId: user.value.id, companyId };
  const gc = await gcs.addGc(t.app, actor, `${name} GC`);
  if (!gc.ok) throw new Error(gc.reason);
  const input = { name: `${name} job`, gcId: gc.value.id, trade: "hvac" as const, timeZone: "UTC", noticeDays: null };
  const job = await jobs.addJob(t.app, actor, randomUUID(), input);
  if (!job.ok) throw new Error(job.reason);
  const extra = await extras.logExtra(t.app, actor, job.value.id, randomUUID(), logged(name));
  if (!extra.ok) throw new Error(extra.reason);
  const entryId = randomUUID();
  await billing.addBilling(t.app, actor, extra.value.id, entryId, entry);
  await changeOrders.saveChangeOrder(t.app, actor, extra.value.id, { version: 1, status: "not_sent", savedAt: null }, order);
  await extras.makeCrewLink(t.app, actor, job.value.id, false);
  return { actor, gc: gc.value, job: job.value, extra: extra.value, entryId };
}

const everythingOfB = () =>
  t.admin.transaction(async (tx) => ({
    users: await tx.query("select * from office_users where company_id = $1 order by id", [b.actor.companyId]),
    gcs: await tx.query("select * from gcs where company_id = $1 order by id", [b.actor.companyId]),
    jobs: await tx.query("select * from jobs where company_id = $1 order by id", [b.actor.companyId]),
    extras: await tx.query("select * from extras where company_id = $1 order by id", [b.actor.companyId]),
    links: await tx.query("select * from crew_links where company_id = $1 order by id", [b.actor.companyId]),
    confirmations: await tx.query("select * from confirmations where company_id = $1 order by id", [b.actor.companyId]),
    billing: await tx.query("select * from billing_entries where company_id = $1 order by id", [b.actor.companyId]),
    orders: await tx.query("select * from change_orders where company_id = $1 order by extra_id", [b.actor.companyId]),
    events: await tx.query("select * from events where company_id = $1 order by id", [b.actor.companyId]),
  }));

beforeAll(async () => {
  t = await createTestDb();
  a = await side("Alpha");
  b = await side("Bravo");
}, 60_000);
afterAll(() => t?.close());

const input = () => ({ name: "Taken", gcId: a.gc.id, trade: "hvac" as const, timeZone: "UTC", noticeDays: null });

const cases: Record<string, () => Promise<void>> = {
  listPeople: async () => {
    expect((await people.listPeople(t.app, a.actor)).map((p) => p.email)).toEqual([a.actor.email]);
  },
  inviteColleague: async () => {
    // The one thing A can learn is that the address is taken, as designed.
    expect(await people.inviteColleague(t.app, a.actor, b.actor.email, [])).toEqual({ ok: false, reason: "in_use" });
  },
  removeColleague: async () => {
    expect(await people.removeColleague(t.app, a.actor, b.actor.userId)).toEqual(refused);
  },
  listGcs: async () => {
    expect(await gcs.listGcs(t.app, a.actor)).toEqual([a.gc]);
  },
  addGc: async () => {
    const same = await gcs.addGc(t.app, a.actor, b.gc.name);
    expect(same.ok && same.value.id !== b.gc.id).toBe(true);
    await t.admin.transaction((tx) => tx.query("delete from gcs where company_id = $1 and id <> $2", [a.actor.companyId, a.gc.id]));
  },
  renameGc: async () => {
    expect(await gcs.renameGc(t.app, a.actor, b.gc.id, b.gc.name, "Taken")).toEqual(refused);
  },
  listJobs: async () => {
    expect(await jobs.listJobs(t.app, a.actor)).toEqual([a.job]);
  },
  getJob: async () => {
    expect(await jobs.getJob(t.app, a.actor, b.job.id)).toBeNull();
  },
  listJobHistory: async () => {
    expect(await jobs.listJobHistory(t.app, a.actor, b.job.id)).toEqual([]);
  },
  addJob: async () => {
    expect(await jobs.addJob(t.app, a.actor, b.job.id, input())).toEqual(refused);
    expect(await jobs.addJob(t.app, a.actor, randomUUID(), { ...input(), gcId: b.gc.id })).toEqual(refused);
  },
  updateJob: async () => {
    expect(await jobs.updateJob(t.app, a.actor, b.job.id, b.job, input())).toEqual(refused);
    expect(await jobs.updateJob(t.app, a.actor, a.job.id, a.job, { ...input(), gcId: b.gc.id })).toEqual(refused);
  },
  setJobClosed: async () => {
    expect(await jobs.setJobClosed(t.app, a.actor, b.job.id, true)).toEqual(refused);
  },
  listExtras: async () => {
    expect(await extras.listExtras(t.app, a.actor, b.job.id)).toEqual([]);
    expect((await extras.listExtras(t.app, a.actor)).map((e) => e.id)).toEqual([a.extra.id]);
  },
  getExtra: async () => {
    expect(await extras.getExtra(t.app, a.actor, b.extra.id)).toBeNull();
  },
  logExtra: async () => {
    expect(await extras.logExtra(t.app, a.actor, b.job.id, randomUUID(), logged("A"))).toEqual(refused);
    expect(await extras.logExtra(t.app, a.actor, a.job.id, b.extra.id, logged("A"))).toEqual(refused);
  },
  sendExtra: async () => {
    expect(await extras.sendExtra(t.app, a.actor, b.extra.id, false, new Date())).toEqual(refused);
  },
  reviseExtra: async () => {
    expect(await extras.reviseExtra(t.app, a.actor, b.extra.id, 1, logged("A"))).toEqual(refused);
  },
  saveNotes: async () => {
    expect(await extras.saveNotes(t.app, a.actor, b.extra.id, b.extra, { labor: "x", material: "", started: true })).toEqual(refused);
  },
  voidExtra: async () => {
    expect(await extras.voidExtra(t.app, a.actor, b.extra.id, b.extra, "Because")).toEqual(refused);
  },
  markNotice: async () => {
    expect(await extras.markNotice(t.app, a.actor, b.extra.id, null, "2026-01-05", new Date())).toEqual(refused);
  },
  crewLinkSince: async () => {
    expect(await extras.crewLinkSince(t.app, a.actor, b.job.id)).toBeNull();
  },
  makeCrewLink: async () => {
    expect(await extras.makeCrewLink(t.app, a.actor, b.job.id, true)).toEqual(refused);
  },
  listBilling: async () => {
    expect(await billing.listBilling(t.app, a.actor, b.extra.id)).toEqual([]);
  },
  addBilling: async () => {
    expect(await billing.addBilling(t.app, a.actor, b.extra.id, randomUUID(), entry)).toEqual(refused);
    expect(await billing.addBilling(t.app, a.actor, a.extra.id, b.entryId, entry)).toEqual(refused);
  },
  strikeBilling: async () => {
    expect(await billing.strikeBilling(t.app, a.actor, b.extra.id, b.entryId)).toEqual(refused);
    expect(await billing.strikeBilling(t.app, a.actor, a.extra.id, b.entryId)).toEqual(refused);
  },
  summarizeJobs: async () => {
    expect((await billing.summarizeJobs(t.app, a.actor)).map((s) => s.jobId)).toEqual([a.job.id]);
  },
  exportRows: async () => {
    expect((await billing.exportRows(t.app, a.actor)).map((r) => r.request)).toEqual(["Asked of Alpha"]);
  },
  getChangeOrder: async () => {
    expect(await changeOrders.getChangeOrder(t.app, a.actor, b.extra.id)).toBeNull();
  },
  saveChangeOrder: async () => {
    expect(await changeOrders.saveChangeOrder(t.app, a.actor, b.extra.id, { version: 1, status: "not_sent", savedAt: null }, order)).toEqual(refused);
  },
};

describe("company A cannot reach company B", () => {
  it("has a case for every office function", async () => {
    const files = readdirSync(join(process.cwd(), "src/lib/office")).filter((f) => !f.endsWith(".test.ts"));
    expect(files).toContain("jobs.ts");
    const modules = await Promise.all(files.map((f) => import(`./${f.replace(/\.ts$/, "")}.ts`)));
    const exported = modules
      .flatMap((m) => Object.entries(m as Record<string, unknown>))
      .filter(([name, value]) => typeof value === "function" && !NOT_FOR_OFFICES.includes(name))
      .map(([name]) => name);
    expect(Object.keys(cases).sort()).toEqual([...exported].sort());
  });

  it.each(Object.keys(cases))("%s", async (name) => {
    const before = await everythingOfB();
    await cases[name]();
    expect(await everythingOfB()).toEqual(before);
  });
});
