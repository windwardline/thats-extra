import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import type { Db } from "@/lib/db/types";
import { createCompany, listCompanies, setSuspended } from "@/lib/office/companies";
import { addGc, listGcs } from "@/lib/office/gcs";
import { addJob, getJob, listJobs, setJobClosed, updateJob, type JobInput } from "@/lib/office/jobs";
import { inviteColleague, inviteFromOwner, listPeople, removeColleague } from "@/lib/office/people";
import type { OfficeActor, OwnerActor, Result } from "@/lib/office/result";

const OWNERS = ["owner@example.com"];
const owner: OwnerActor = { kind: "owner", email: OWNERS[0] };

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);
afterAll(() => t?.close());

function must<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`refused: ${result.reason}`);
  return result.value;
}

const address = () => `${randomUUID()}@example.com`;

/** A company with one office user and one GC. */
async function office(email = address()) {
  const companyId = randomUUID();
  must(await createCompany(t.app, owner, { id: companyId, name: "Test Electric" }));
  const user = must(await inviteFromOwner(t.app, owner, companyId, email, OWNERS));
  const actor: OfficeActor = { kind: "office", email, userId: user.id, companyId };
  const gc = must(await addGc(t.app, actor, "Harbor Builders"));
  const input: JobInput = { name: "Midtown", gcId: gc.id, trade: "electrical", timeZone: "America/New_York", noticeDays: null };
  return { actor, gc, input };
}

const events = (companyId: string) =>
  t.admin.transaction((tx) =>
    tx.query<{ kind: string; actor_kind: string; actor_label: string; job_id: string | null; detail: unknown }>(
      "select kind, actor_kind, actor_label, job_id, detail from events where company_id = $1 order by id",
      [companyId],
    ),
  );

describe("people", () => {
  // The answer to the first try may have been lost on the way back.
  it("treats capitals and spaces as the same person, and answers a repeat like the first", async () => {
    const { actor } = await office();
    const user = must(await inviteColleague(t.app, actor, "  Sam.Ortiz@Example.com ", OWNERS));
    expect(user.email).toBe("sam.ortiz@example.com");
    expect(await inviteColleague(t.app, actor, "SAM.ORTIZ@example.com", OWNERS)).toEqual({
      ok: true,
      value: user,
    });
    expect((await listPeople(t.app, actor)).filter((p) => p.email === user.email)).toHaveLength(1);
  });

  it("refuses an address another company uses, until it is removed there", async () => {
    const a = await office();
    const b = await office();
    const shared = address();
    const user = must(await inviteColleague(t.app, a.actor, shared, OWNERS));
    expect(await inviteColleague(t.app, b.actor, shared, OWNERS)).toEqual({ ok: false, reason: "in_use" });
    must(await removeColleague(t.app, a.actor, user.id));
    expect(must(await inviteColleague(t.app, b.actor, shared, OWNERS)).email).toBe(shared);
  });

  it("refuses an owner address and anything that is not an address", async () => {
    const { actor } = await office();
    expect(await inviteColleague(t.app, actor, "Owner@Example.com", OWNERS)).toEqual({ ok: false, reason: "in_use" });
    for (const bad of ["", "sam", "sam@", "a@b.com, c@d.com"]) {
      expect(await inviteColleague(t.app, actor, bad, OWNERS), bad).toEqual({ ok: false, reason: "invalid" });
    }
  });

  it("keeps the last office user", async () => {
    const { actor } = await office();
    expect(await removeColleague(t.app, actor, actor.userId)).toEqual({ ok: false, reason: "last_user" });
    expect(await listPeople(t.app, actor)).toHaveLength(1);
  });

  it("refuses every change by someone who has been removed", async () => {
    const { actor, input } = await office();
    const user = must(await inviteColleague(t.app, actor, address(), OWNERS));
    const job = must(await addJob(t.app, actor, randomUUID(), input));
    must(await removeColleague(t.app, actor, user.id));
    const gone: OfficeActor = { ...actor, userId: user.id, email: user.email };
    const before = await events(actor.companyId);

    const refused = { ok: false, reason: "removed" };
    expect(await addJob(t.app, gone, randomUUID(), input)).toEqual(refused);
    expect(await updateJob(t.app, gone, job.id, { ...input, name: "New" })).toEqual(refused);
    expect(await setJobClosed(t.app, gone, job.id, true)).toEqual(refused);
    expect(await addGc(t.app, gone, "Another GC")).toEqual(refused);
    expect(await inviteColleague(t.app, gone, address(), OWNERS)).toEqual(refused);
    expect(await removeColleague(t.app, gone, actor.userId)).toEqual(refused);
    expect(await events(actor.companyId)).toEqual(before);
  });

  it("refuses someone removed while their own removal of a colleague waits its turn", async () => {
    const { actor } = await office();
    const second = must(await inviteColleague(t.app, actor, address(), OWNERS));
    // Lands the removal in the gap between the first check and the lock.
    const late: Db = {
      transaction: (fn) =>
        t.app.transaction((tx) =>
          fn({
            query: async (sql, params) => {
              if (sql.includes("for update")) {
                await tx.query("update office_users set removed_at = now() where id = $1", [actor.userId]);
              }
              return tx.query(sql, params);
            },
          }),
        ),
    };
    expect(await removeColleague(late, actor, second.id)).toEqual({ ok: false, reason: "removed" });
    expect((await listPeople(t.app, actor)).map((p) => p.id)).toContain(second.id);
  });

  it("does not call a corrected retry saved when the first try was", async () => {
    const { actor, input } = await office();
    const id = randomUUID();
    must(await addJob(t.app, actor, id, { ...input, name: "Midtwon" }));
    expect(await addJob(t.app, actor, id, { ...input, name: "Midtwon" })).toMatchObject({ ok: true });
    for (const change of [{ name: "Midtown" }, { trade: "hvac" as const }, { timeZone: "UTC" }]) {
      const retry = await addJob(t.app, actor, id, { ...input, name: "Midtwon", ...change });
      expect(retry).toEqual({ ok: false, reason: "already_added" });
    }
    const company = { id: actor.companyId, name: "Test Electric" };
    expect(await createCompany(t.app, owner, company)).toMatchObject({ ok: true });
    expect(await createCompany(t.app, owner, { ...company, name: "Test Electrical" })).toEqual({
      ok: false,
      reason: "already_added",
    });
  });

  // PGlite has one connection, so only a real server can run two at once.
  it.runIf(process.env.TEST_DATABASE_URL)("keeps one when two remove each other at once", async () => {
    for (let round = 0; round < 10; round++) {
      const { actor } = await office();
      const other = must(await inviteColleague(t.app, actor, address(), OWNERS));
      const results = await Promise.all([
        removeColleague(t.app, actor, other.id),
        removeColleague(t.app, { ...actor, userId: other.id, email: other.email }, actor.userId),
      ]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(await listPeople(t.app, actor)).toHaveLength(1);
    }
  });
});

describe("companies", () => {
  it("lists each company with its office users and whether it is suspended", async () => {
    const { actor } = await office();
    must(await setSuspended(t.app, owner, actor.companyId, true));
    const found = (await listCompanies(t.app, owner)).find((c) => c.id === actor.companyId);
    expect(found).toEqual({ id: actor.companyId, name: "Test Electric", suspended: true, officeUsers: [actor.email] });
  });

  it("creates one company for a double tap", async () => {
    const input = { id: randomUUID(), name: "Twice Electric" };
    must(await createCompany(t.app, owner, input));
    must(await createCompany(t.app, owner, input));
    expect((await listCompanies(t.app, owner)).filter((c) => c.name === input.name)).toHaveLength(1);
    expect(await events(input.id)).toHaveLength(1);
  });

  it("refuses a company that does not exist and a blank name", async () => {
    expect(await setSuspended(t.app, owner, randomUUID(), true)).toEqual({ ok: false, reason: "not_found" });
    expect(await inviteFromOwner(t.app, owner, randomUUID(), address(), OWNERS)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await createCompany(t.app, owner, { id: randomUUID(), name: "  " })).toEqual({
      ok: false,
      reason: "invalid",
    });
  });

  it("suspended: reading works and every write is refused", async () => {
    const { actor, input } = await office();
    const job = must(await addJob(t.app, actor, randomUUID(), input));
    const other = must(await inviteColleague(t.app, actor, address(), OWNERS));
    must(await setSuspended(t.app, owner, actor.companyId, true));
    const before = await events(actor.companyId);

    expect(await listJobs(t.app, actor)).toHaveLength(1);
    expect(await getJob(t.app, actor, job.id)).toEqual(job);
    expect(await listGcs(t.app, actor)).toHaveLength(1);
    expect(await listPeople(t.app, actor)).toHaveLength(2);

    const refused = { ok: false, reason: "suspended" };
    expect(await addJob(t.app, actor, randomUUID(), input)).toEqual(refused);
    expect(await updateJob(t.app, actor, job.id, { ...input, name: "New" })).toEqual(refused);
    expect(await setJobClosed(t.app, actor, job.id, true)).toEqual(refused);
    expect(await addGc(t.app, actor, "Another GC")).toEqual(refused);
    expect(await inviteColleague(t.app, actor, address(), OWNERS)).toEqual(refused);
    expect(await removeColleague(t.app, actor, other.id)).toEqual(refused);
    expect(await events(actor.companyId)).toEqual(before);

    must(await setSuspended(t.app, owner, actor.companyId, false));
    must(await addJob(t.app, actor, randomUUID(), input));
  });
});

describe("GCs and jobs", () => {
  it("returns the GC already listed when the name differs only in capitals", async () => {
    const { actor, gc } = await office();
    expect(must(await addGc(t.app, actor, " HARBOR  builders "))).toEqual(gc);
    expect(await listGcs(t.app, actor)).toEqual([gc]);
  });

  it("adds one job for a double tap", async () => {
    const { actor, input } = await office();
    const id = randomUUID();
    const first = must(await addJob(t.app, actor, id, input));
    expect(first).toEqual({ ...input, id, gcName: "Harbor Builders", closed: false });
    expect(must(await addJob(t.app, actor, id, input))).toEqual(first);
    expect(await listJobs(t.app, actor)).toHaveLength(1);
    expect((await events(actor.companyId)).filter((e) => e.kind === "job_added")).toHaveLength(1);
  });

  it("refuses bad details", async () => {
    const { actor, input } = await office();
    const bad: Partial<JobInput>[] = [
      { timeZone: "Mars/Base" },
      { timeZone: "+05:00" },
      { name: " " },
      { name: "x".repeat(121) },
      { trade: "plumbing" as JobInput["trade"] },
      { gcId: "nope" },
    ];
    for (const change of bad) {
      const result = await addJob(t.app, actor, randomUUID(), { ...input, ...change });
      expect(result, JSON.stringify(change)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await addJob(t.app, actor, "nope", input)).toEqual({ ok: false, reason: "invalid" });
    expect(await getJob(t.app, actor, "nope")).toBeNull();
  });

  it("takes line breaks and control characters out of a name", async () => {
    const { actor, input } = await office();
    const job = must(await addJob(t.app, actor, randomUUID(), { ...input, name: " Midtown\n\u0000Tower " }));
    expect(job.name).toBe("Midtown Tower");
  });

  it("lists open jobs before closed ones, newest first", async () => {
    const { actor, input } = await office();
    const ids = [];
    for (const name of ["One", "Two", "Three"]) {
      ids.push(must(await addJob(t.app, actor, randomUUID(), { ...input, name })).id);
    }
    must(await setJobClosed(t.app, actor, ids[2], true));
    expect((await listJobs(t.app, actor)).map((j) => j.name)).toEqual(["Two", "One", "Three"]);
  });
});

describe("history", () => {
  it("writes one event for each change, naming who did it, and none for a refusal", async () => {
    const { actor, input } = await office();
    const user = must(await inviteColleague(t.app, actor, address(), OWNERS));
    must(await removeColleague(t.app, actor, user.id));
    const { id } = must(await addJob(t.app, actor, randomUUID(), input));
    must(await updateJob(t.app, actor, id, { ...input, name: "Midtown Tower", trade: "hvac" }));
    must(await setJobClosed(t.app, actor, id, true));
    must(await setJobClosed(t.app, actor, id, false));
    must(await setSuspended(t.app, owner, actor.companyId, true));
    must(await setSuspended(t.app, owner, actor.companyId, false));

    // None of these changes anything.
    must(await updateJob(t.app, actor, id, { ...input, name: "Midtown Tower", trade: "hvac" }));
    must(await setJobClosed(t.app, actor, id, false));
    must(await setSuspended(t.app, owner, actor.companyId, false));
    await removeColleague(t.app, actor, actor.userId);
    await addJob(t.app, actor, randomUUID(), { ...input, name: "" });

    const all = await events(actor.companyId);
    expect(all.map((e) => [e.kind, e.actor_kind])).toEqual([
      ["company_added", "owner"],
      ["person_invited", "owner"],
      ["gc_added", "office"],
      ["person_invited", "office"],
      ["person_removed", "office"],
      ["job_added", "office"],
      ["job_changed", "office"],
      ["job_closed", "office"],
      ["job_reopened", "office"],
      ["company_suspended", "owner"],
      ["company_restored", "owner"],
    ]);
    for (const e of all) expect(e.actor_label).toBe(e.actor_kind === "owner" ? owner.email : actor.email);
    const changed = all.find((e) => e.kind === "job_changed");
    expect(changed).toMatchObject({
      job_id: id,
      detail: { name: { from: "Midtown", to: "Midtown Tower" }, trade: { from: "electrical", to: "hvac" } },
    });
  });
});
