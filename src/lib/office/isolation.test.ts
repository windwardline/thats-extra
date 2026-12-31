import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import * as companies from "@/lib/office/companies";
import * as gcs from "@/lib/office/gcs";
import * as jobs from "@/lib/office/jobs";
import * as people from "@/lib/office/people";
import type { OfficeActor, OwnerActor } from "@/lib/office/result";

// Company A tries every office function with company B's ids. The list of
// functions comes from the folder, so a new one fails here until it has a case.

const NOT_FOR_OFFICES = [
  "normalizeEmail", // these six touch no records themselves
  "invitation",
  "zoneLabel",
  "ok",
  "refuse",
  "officeWrite",
  "addEvent", // runs only inside a change made by one of the others
  "listCompanies", // these four take an OwnerActor
  "createCompany",
  "setSuspended",
  "inviteFromOwner",
];

const owner: OwnerActor = { kind: "owner", email: "owner@example.com" };
const refused = { ok: false, reason: "not_found" };

type Side = { actor: OfficeActor; gc: gcs.Gc; job: jobs.Job };
let t: TestDb;
let a: Side;
let b: Side;

async function side(name: string): Promise<Side> {
  const companyId = randomUUID();
  await companies.createCompany(t.app, owner, { id: companyId, name });
  const email = `${name.toLowerCase()}@example.com`;
  const user = await people.inviteFromOwner(t.app, owner, companyId, email, []);
  if (!user.ok) throw new Error(user.reason);
  const actor: OfficeActor = { kind: "office", email, userId: user.value.id, companyId };
  const gc = await gcs.addGc(t.app, actor, `${name} GC`);
  if (!gc.ok) throw new Error(gc.reason);
  const input = { name: `${name} job`, gcId: gc.value.id, trade: "hvac" as const, timeZone: "UTC" };
  const job = await jobs.addJob(t.app, actor, randomUUID(), input);
  if (!job.ok) throw new Error(job.reason);
  return { actor, gc: gc.value, job: job.value };
}

const everythingOfB = () =>
  t.admin.transaction(async (tx) => ({
    users: await tx.query("select * from office_users where company_id = $1 order by id", [b.actor.companyId]),
    gcs: await tx.query("select * from gcs where company_id = $1 order by id", [b.actor.companyId]),
    jobs: await tx.query("select * from jobs where company_id = $1 order by id", [b.actor.companyId]),
    events: await tx.query("select * from events where company_id = $1 order by id", [b.actor.companyId]),
  }));

beforeAll(async () => {
  t = await createTestDb();
  a = await side("Alpha");
  b = await side("Bravo");
}, 60_000);
afterAll(() => t?.close());

const input = () => ({ name: "Taken", gcId: a.gc.id, trade: "hvac" as const, timeZone: "UTC" });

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
  listJobs: async () => {
    expect(await jobs.listJobs(t.app, a.actor)).toEqual([a.job]);
  },
  getJob: async () => {
    expect(await jobs.getJob(t.app, a.actor, b.job.id)).toBeNull();
  },
  addJob: async () => {
    expect(await jobs.addJob(t.app, a.actor, b.job.id, input())).toEqual(refused);
    expect(await jobs.addJob(t.app, a.actor, randomUUID(), { ...input(), gcId: b.gc.id })).toEqual(refused);
  },
  updateJob: async () => {
    expect(await jobs.updateJob(t.app, a.actor, b.job.id, input())).toEqual(refused);
    expect(await jobs.updateJob(t.app, a.actor, a.job.id, { ...input(), gcId: b.gc.id })).toEqual(refused);
  },
  setJobClosed: async () => {
    expect(await jobs.setJobClosed(t.app, a.actor, b.job.id, true)).toEqual(refused);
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
