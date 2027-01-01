import { randomUUID } from "node:crypto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeJob, correctGc, correctJob, createJob, invitePerson, removePerson } from "@/app/(private)/app/actions";
import JobsPage from "@/app/(private)/app/page";
import JobPage from "@/app/(private)/app/jobs/[id]/page";
import EditJobPage from "@/app/(private)/app/jobs/[id]/edit/page";
import NewJobPage from "@/app/(private)/app/jobs/new/page";
import PeoplePage from "@/app/(private)/app/people/page";
import { JobForm } from "@/components/job-form";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import { createCompany, setSuspended } from "@/lib/office/companies";
import { addGc, listGcs } from "@/lib/office/gcs";
import { addJob, getJob, listJobs, type JobInput } from "@/lib/office/jobs";
import { inviteColleague, inviteFromOwner, listPeople } from "@/lib/office/people";
import type { OfficeActor, OwnerActor, Result } from "@/lib/office/result";

const at = vi.hoisted(() => ({ email: null as string | null, db: undefined as unknown, endSession: vi.fn(async () => {}) }));
vi.mock("@/lib/auth/supabase", () => ({ sessionEmail: async () => at.email, endSession: at.endSession }));
vi.mock("@/lib/db/client", async (original) => ({
  ...(await original<typeof import("@/lib/db/client")>()),
  getDb: () => at.db,
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const OWNER = "owner@example.com";
const owner: OwnerActor = { kind: "owner", email: OWNER };
const must = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.reason);
  return r.value;
};

type Office = { actor: OfficeActor; gcId: string; jobId: string };
let t: TestDb;
let ours: Office;
let theirs: Office;

async function office(name: string, jobName: string): Promise<Office> {
  const companyId = randomUUID();
  const email = `sam@${name.toLowerCase()}.com`;
  must(await createCompany(t.app, owner, { id: companyId, name }));
  const user = must(await inviteFromOwner(t.app, owner, companyId, email, [OWNER]));
  const actor: OfficeActor = { kind: "office", email, userId: user.id, companyId };
  const gcId = must(await addGc(t.app, actor, `${name} GC`)).id;
  const jobId = randomUUID();
  must(await addJob(t.app, actor, jobId, { name: jobName, gcId, trade: "electrical", timeZone: "America/New_York", noticeDays: null }));
  return { actor, gcId, jobId };
}

beforeAll(async () => {
  for (const name of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "DATABASE_URL"]) {
    vi.stubEnv(name, "test");
  }
  vi.stubEnv("OWNER_EMAILS", OWNER);
  t = await createTestDb();
  ours = await office("Ours", "<b>Tower</b> & Annex");
  theirs = await office("Theirs", "Hidden Clinic");
}, 60_000);
afterAll(async () => {
  vi.unstubAllEnvs();
  await t?.close();
});
beforeEach(() => {
  at.email = ours.actor.email;
  at.db = t.app;
  at.endSession.mockClear();
});

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};
const job = (fields: Record<string, string> = {}) =>
  form({ id: randomUUID(), name: "New job", gcId: ours.gcId, gcName: "", trade: "hvac", timeZone: "America/Chicago", ...fields });
/** The job as the page showed it when the form was opened. */
const seen = (): JobInput => ({ name: "<b>Tower</b> & Annex", gcId: ours.gcId, trade: "electrical", timeZone: "America/New_York", noticeDays: null });
const at_ = (id: string) => ({ params: Promise.resolve({ id }) });
const written = () =>
  t.admin.transaction((tx) =>
    tx.query("select (select count(*) from jobs) j, (select count(*) from office_users) u, (select count(*) from gcs) g, (select count(*) from events) e"),
  );
const outcome = (work: Promise<unknown>) =>
  work.then(
    () => "stayed",
    (err: { digest?: string }) => (err.digest?.startsWith("NEXT_REDIRECT") ? err.digest.split(";")[2] : (err.digest ?? err)),
  );

const pages = {
  jobs: () => JobsPage(),
  job: () => JobPage(at_(ours.jobId)),
  edit: () => EditJobPage(at_(ours.jobId)),
  new: () => NewJobPage(),
  people: () => PeoplePage(),
};

describe("office pages", () => {
  it("shows this company's jobs only", async () => {
    const html = renderToStaticMarkup(await JobsPage());
    expect(html).toContain("Annex");
    expect(html).toContain("Ours GC");
    expect(html).not.toMatch(/Hidden Clinic|Theirs/);
  });

  it("shows a job name containing HTML as text", async () => {
    for (const page of [pages.jobs, pages.job]) {
      const html = renderToStaticMarkup(await page());
      expect(html).toContain("&lt;b&gt;Tower&lt;/b&gt; &amp; Annex");
      expect(html).not.toContain("<b>");
    }
  });

  it("answers another company's job address like one that never existed", async () => {
    for (const Page of [JobPage, EditJobPage]) {
      const missing = await outcome(Page(at_(randomUUID())));
      expect(missing).toBe("NEXT_HTTP_ERROR_FALLBACK;404");
      expect(await outcome(Page(at_(theirs.jobId)))).toBe(missing);
      expect(await outcome(Page(at_("not-an-id")))).toBe(missing);
    }
  });

  it("gives every page one main heading, and says who is signed in", async () => {
    for (const [name, page] of Object.entries(pages)) {
      const html = renderToStaticMarkup(await page());
      expect(html.match(/<h1[ >]/g), name).toHaveLength(1);
      expect(html, name).toContain(ours.actor.email);
    }
  });

  // A browser that puts old text back after a reload would undo the change the reload was for.
  it("asks the browser not to refill a correction after a reload", async () => {
    const forms = renderToStaticMarkup(await EditJobPage(at_(ours.jobId))).match(/<form[^>]*>/g)!.filter((f) => f.includes("noValidate"));
    expect(forms).toHaveLength(2);
    for (const tag of forms) expect(tag).toContain('autoComplete="off"');
  });

  it("sends an owner to the owner page and a stranger to sign in", async () => {
    for (const [email, address] of [[OWNER, "/owner"], [null, "/signin"], ["x@x.com", "/signin"]] as const) {
      at.email = email;
      for (const [name, page] of Object.entries(pages)) expect(await outcome(page()), name).toBe(address);
    }
  });

  it("shows a paused company its records and nothing that changes them", async () => {
    must(await setSuspended(t.app, owner, ours.actor.companyId, true));
    for (const [name, page] of Object.entries(pages)) {
      const html = renderToStaticMarkup(await page());
      expect(html, name).toContain("This account is paused. You can read your records but not add to them.");
      // Sign out is the one control left.
      expect(html.match(/<button/g), name).toHaveLength(1);
      expect(html, name).not.toMatch(/<(input|select|dialog)|\/app\/jobs\/new|\/edit"/);
    }
    expect(renderToStaticMarkup(await JobsPage())).toContain("Annex");
    expect(await createJob(job())).toEqual({
      error: "This account is paused. You can read your records but not add to them.",
    });
    must(await setSuspended(t.app, owner, ours.actor.companyId, false));
  });
});

describe("office actions", () => {
  it("refuse an owner and a signed-out visitor, and write nothing", async () => {
    const before = await written();
    for (const [email, address] of [[OWNER, "/owner"], [null, "/signin"]] as const) {
      at.email = email;
      expect(await outcome(createJob(job()))).toBe(address);
      expect(await outcome(correctJob(ours.jobId, seen(), job()))).toBe(address);
      expect(await outcome(closeJob(ours.jobId, true))).toBe(address);
      expect(await outcome(correctGc(ours.gcId, "Ours GC", form({ gcName: "New" })))).toBe(address);
      expect(await outcome(invitePerson(form({ email: "x@ours.com" })))).toBe(address);
      expect(await outcome(removePerson(ours.actor.userId))).toBe(address);
    }
    expect(await written()).toEqual(before);
  });

  it("cannot reach another company's job, GC or person", async () => {
    const before = await written();
    expect(await correctJob(theirs.jobId, seen(), job())).toMatchObject({ error: expect.any(String) });
    expect(await closeJob(theirs.jobId, true)).toMatchObject({ error: expect.any(String) });
    expect(await correctGc(theirs.gcId, "Theirs GC", form({ gcName: "New" }))).toMatchObject({ error: expect.any(String) });
    expect(await createJob(job({ gcId: theirs.gcId }))).toMatchObject({ error: expect.any(String) });
    expect(await removePerson(theirs.actor.userId)).toMatchObject({ error: expect.any(String) });
    expect(await written()).toEqual(before);
  });

  it("add a job with a new GC once, however many times it is sent", async () => {
    const sent = job({ gcId: "new", gcName: "Fresh GC" });
    const id = String(sent.get("id"));
    expect(await outcome(createJob(sent))).toBe(`/app/jobs/${id}`);
    expect(await outcome(createJob(sent))).toBe(`/app/jobs/${id}`);
    expect((await listJobs(t.app, ours.actor)).filter((j) => j.id === id)).toMatchObject([{ gcName: "Fresh GC", trade: "hvac" }]);
    expect((await listGcs(t.app, ours.actor)).filter((g) => g.name === "Fresh GC")).toHaveLength(1);
  });

  it("say so when a changed retry follows a save whose answer was lost", async () => {
    const id = randomUUID();
    await outcome(createJob(job({ id, name: "Midtwon" })));
    expect(await createJob(job({ id, name: "Midtown" }))).toEqual({
      error: "An earlier try already saved this job. Open it from Jobs to correct it.",
    });
  });

  it("name the field to correct, and add no GC for a job that was refused", async () => {
    const before = await written();
    expect(await createJob(job({ name: " ", gcId: "new", gcName: "Stray GC" }))).toMatchObject({ field: "name" });
    expect(await createJob(job({ gcId: "" }))).toMatchObject({ field: "gcId" });
    expect(await createJob(job({ gcId: "new", gcName: " " }))).toMatchObject({ field: "gcName" });
    expect(await createJob(job({ trade: "plumbing" }))).toMatchObject({ field: "trade" });
    expect(await createJob(job({ timeZone: "" }))).toMatchObject({ field: "timeZone" });
    expect(await written()).toEqual(before);
  });

  it("correct, close and reopen a job", async () => {
    expect(await outcome(correctJob(ours.jobId, seen(), job({ name: "Tower Two" })))).toBe(`/app/jobs/${ours.jobId}`);
    expect(await closeJob(ours.jobId, true)).toBeNull();
    expect(await getJob(t.app, ours.actor, ours.jobId)).toMatchObject({ name: "Tower Two", closed: true });
    expect(renderToStaticMarkup(await JobPage(at_(ours.jobId)))).toContain("Reopen job");
    expect(await closeJob(ours.jobId, false)).toBeNull();
  });

  it("keep the first of two corrections, and tell the second person", async () => {
    const id = randomUUID();
    must(await addJob(t.app, ours.actor, id, seen()));
    await outcome(correctJob(id, seen(), job({ noticeDays: "7" })));
    expect(await correctJob(id, seen(), job({ name: "Lost" }))).toEqual({
      error: "This changed after you opened it. Copy what you want to keep, then reload the page.",
    });
    expect(await getJob(t.app, ours.actor, id)).toMatchObject({ name: "New job", noticeDays: 7 });
  });

  it("correct a GC's name from a job's details", async () => {
    const id = randomUUID();
    const gc = must(await addGc(t.app, ours.actor, "Harbr Builders"));
    must(await addJob(t.app, ours.actor, id, { ...seen(), gcId: gc.id }));
    expect(renderToStaticMarkup(await EditJobPage(at_(id)))).toContain("Correct the name Harbr Builders");
    expect(await correctGc(gc.id, gc.name, form({ gcName: " " }))).toMatchObject({ field: "gcName" });
    expect(await correctGc(gc.id, gc.name, form({ gcName: "ours gc" }))).toEqual({
      field: "gcName",
      error: "That name is already on your list. To use it, choose it as the job’s general contractor.",
    });
    expect(await correctGc(gc.id, gc.name, form({ gcName: "Harbor Builders" }))).toEqual({ done: "Saved." });
    expect(renderToStaticMarkup(await JobPage(at_(id)))).toContain("Harbor Builders");
  });

  it("invite and remove people, and sign out someone who removes themselves", async () => {
    expect(await removePerson(ours.actor.userId)).toMatchObject({ error: expect.stringContaining("Invite someone else first") });
    expect(await invitePerson(form({ email: "Pat@Ours.com" }))).toMatchObject({ copy: expect.stringContaining("/signin with pat@ours.com.") });
    const html = renderToStaticMarkup(await PeoplePage());
    expect(html).toContain("Remove pat@ours.com?");
    expect(html).toContain("You will be signed out.");
    expect(html).toContain("A crew link they have works until your office replaces it.");
    const extra = must(await inviteColleague(t.app, ours.actor, "lee@ours.com", [OWNER]));
    expect(await removePerson(extra.id)).toBeNull();
    expect(at.endSession).not.toHaveBeenCalled();
    expect(await outcome(removePerson(ours.actor.userId))).toBe("/signin");
    expect(at.endSession).toHaveBeenCalledOnce();
    at.email = "pat@ours.com";
    expect((await listPeople(t.app, ours.actor)).map((p) => p.email)).toEqual(["pat@ours.com"]);
  });
});

describe("the job form", () => {
  it("starts from the job being corrected, and keeps an unusual time zone", () => {
    const html = renderToStaticMarkup(
      createElement(JobForm, {
        action: vi.fn(),
        gcs: [{ id: "g1", name: "Acme GC" }],
        button: "Save",
        job: { name: "Tower", gcId: "g1", trade: "hvac", timeZone: "America/Boise", noticeDays: null },
      }),
    );
    expect(html).toContain('value="Tower"');
    expect(html).toMatch(/<option value="g1" selected="">/);
    expect(html).toMatch(/<option value="America\/Boise" selected="">/);
  });
});
