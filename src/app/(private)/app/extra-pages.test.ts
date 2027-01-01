import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as actions from "@/app/(private)/app/extra-actions";
import { GET as download } from "@/app/(private)/app/export/route";
import OrderPage from "@/app/(private)/app/extras/[id]/change-order/page";
import CorrectPage from "@/app/(private)/app/extras/[id]/correct/page";
import ExtraPage from "@/app/(private)/app/extras/[id]/page";
import LogPage from "@/app/(private)/app/jobs/[id]/log/page";
import JobPage from "@/app/(private)/app/jobs/[id]/page";
import JobsPage from "@/app/(private)/app/page";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import { answerConfirmation } from "@/lib/extras/confirm";
import { createCompany, setSuspended } from "@/lib/office/companies";
import { getChangeOrder } from "@/lib/office/change-orders";
import { getExtra, logExtra, sendExtra } from "@/lib/office/extras";
import { addGc } from "@/lib/office/gcs";
import { addJob, getJob, updateJob } from "@/lib/office/jobs";
import { inviteFromOwner } from "@/lib/office/people";
import type { OfficeActor, OwnerActor, Result } from "@/lib/office/result";

const at = vi.hoisted(() => ({ email: null as string | null, db: undefined as unknown, set: vi.fn() }));
vi.mock("@/lib/auth/supabase", () => ({ sessionEmail: async () => at.email, endSession: vi.fn() }));
vi.mock("@/lib/db/client", async (original) => ({
  ...(await original<typeof import("@/lib/db/client")>()),
  getDb: () => at.db,
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: at.set, has: () => false }), headers: async () => new Headers() }));

const owner: OwnerActor = { kind: "owner", email: "owner@example.com" };
const must = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.reason);
  return r.value;
};
const lights = {
  request: "Move 12 <b>fixtures</b>", askedBy: "Sam Ortiz", location: "Level 3",
  loggedBy: "Dana Reyes", labor: "2 electricians", material: "140 ft MC", started: false,
};

type Office = { actor: OfficeActor; jobId: string; extraId: string };
let t: TestDb;
let ours: Office;
let theirs: Office;

async function office(name: string): Promise<Office> {
  const companyId = randomUUID();
  const email = `sam@${name.toLowerCase()}.com`;
  must(await createCompany(t.app, owner, { id: companyId, name }));
  const user = must(await inviteFromOwner(t.app, owner, companyId, email, []));
  const actor: OfficeActor = { kind: "office", email, userId: user.id, companyId };
  const gcId = must(await addGc(t.app, actor, `${name} GC`)).id;
  const jobId = randomUUID();
  must(await addJob(t.app, actor, jobId, { name: `${name} Tower`, gcId, trade: "electrical", timeZone: "America/New_York", noticeDays: null }));
  return { actor, jobId, extraId: must(await logExtra(t.app, actor, jobId, randomUUID(), lights)).id };
}

beforeAll(async () => {
  for (const name of ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "DATABASE_URL"]) vi.stubEnv(name, "test");
  vi.stubEnv("OWNER_EMAILS", "owner@example.com");
  vi.stubEnv("GROQ_API_KEY", "");
  t = await createTestDb();
}, 60_000);
afterAll(async () => {
  vi.unstubAllEnvs();
  await t?.close();
});
let count = 0;
beforeEach(async () => {
  at.db = t.app;
  at.set.mockClear();
  count += 1;
  ours = await office(`Ours${count}`);
  theirs = await office(`Theirs${count}`);
  at.email = ours.actor.email;
});

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries({ id: randomUUID(), ...fields })) data.set(name, value);
  return data;
};
const props = (id: string) => ({ params: Promise.resolve({ id }) });
const show = async (Page: (p: ReturnType<typeof props>) => Promise<React.ReactElement>, id: string) =>
  renderToStaticMarkup(await Page(props(id)));
const outcome = (work: Promise<unknown>) =>
  work.then(
    () => "stayed",
    (err: { digest?: string }) => (err.digest?.startsWith("NEXT_REDIRECT") ? err.digest.split(";")[2] : (err.digest ?? err)),
  );
const written = () =>
  t.admin.transaction((tx) =>
    tx.query(`select (select count(*) from events) e, (select count(*) from confirmations) c, (select count(*) from crew_links) l,
                     (select count(*) from billing_entries) b, (select count(*) from change_orders) o, (select max(version) from extras) v`),
  );

const calls = (o: Office): Record<string, () => Promise<unknown>> => ({
  logFromOffice: () => actions.logFromOffice(o.jobId, form(lights as never)),
  getLink: () => actions.getLink(o.extraId, false),
  newCrewLink: () => actions.newCrewLink(o.jobId, false),
  correctRequest: () => actions.correctRequest(o.extraId, 1, form({ ...lights, request: "Other" } as never)),
  changeNotes: () => actions.changeNotes(o.extraId, { labor: "", material: "", started: false }, form({ labor: "9 hours", material: "" })),
  voidWithReason: () => actions.voidWithReason(o.extraId, { version: 1, status: "not_sent" }, form({ reason: "Twice" })),
  setNotice: () => actions.setNotice(o.extraId, form({ day: "2026-01-05" })),
  clearNotice: () => actions.clearNotice(o.extraId, "2026-01-05"),
  addEntry: () => actions.addEntry(o.extraId, form({ kind: "submitted", amount: "10", dated: "2027-01-02", note: "" })),
  strikeEntry: () => actions.strikeEntry(o.extraId, randomUUID()),
  saveOrder: () => actions.saveOrder(o.extraId, { version: 1, status: "not_sent", savedAt: null }, form({ title: "T", scope: "S", amount: "" })),
  writeWording: () => actions.writeWording(o.extraId),
});
const pages = { ExtraPage, CorrectPage, OrderPage };

describe("extras: who gets in", () => {
  it("covers every action", () => {
    expect(Object.keys(calls(ours)).sort()).toEqual(Object.keys(actions).sort());
  });

  it("sends a stranger to sign in, and changes nothing", async () => {
    at.email = null;
    const before = await written();
    for (const [name, call] of Object.entries(calls(ours))) expect(await outcome(call()), name).toBe("/signin");
    for (const [name, Page] of Object.entries(pages)) expect(await outcome(Page(props(ours.extraId))), name).toBe("/signin");
    expect(await outcome(download())).toBe("/signin");
    expect(await written()).toEqual(before);
  });

  it("another company's extra does not exist", async () => {
    const before = await written();
    for (const [name, call] of Object.entries(calls(theirs))) expect(await call(), name).toHaveProperty("error");
    for (const [name, Page] of Object.entries(pages)) {
      expect(await outcome(Page(props(theirs.extraId))), name).toMatch(/404/);
    }
    expect(await outcome(LogPage(props(theirs.jobId)))).toMatch(/404/);
    expect(await (await download()).text()).not.toContain("Theirs");
    expect(await written()).toEqual(before);
  });

  it("a paused company reads its records and changes nothing", async () => {
    must(await setSuspended(t.app, owner, ours.actor.companyId, true));
    const before = await written();
    for (const [name, call] of Object.entries(calls(ours))) {
      expect(await call(), name).toEqual({ error: expect.stringContaining("paused") });
    }
    expect(await written()).toEqual(before);
    for (const [name, Page] of Object.entries({ ...pages })) {
      const html = await show(Page, ours.extraId);
      expect(html.match(/<main[\s\S]*<\/main>/)![0], name).not.toContain("<form");
    }
  });
});

describe("extras: the office's pages", () => {
  it("show what was typed as text, never as markup", async () => {
    const html = await show(ExtraPage, ours.extraId);
    expect(html).toContain("Move 12 &lt;b&gt;fixtures&lt;/b&gt;");
    expect(html).not.toContain("<b>fixtures");
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
  });

  it("makes a link once, on our own address, and marks this device as the sender", async () => {
    const answer = await actions.getLink(ours.extraId, false);
    if (!answer || !("sent" in answer)) throw new Error("no link");
    expect(answer.sent.link).toMatch(/^https:\/\/thats-extra\.windwardline\.com\/c\/[\w-]{32}$/);
    expect(answer.sent.message).toContain(answer.sent.link);
    expect(at.set).toHaveBeenCalledWith(`te-sent-${ours.jobId}`, "1", expect.objectContaining({ httpOnly: true, secure: true, path: "/c" }));
    // It cannot be read back from the page afterwards.
    expect(await show(ExtraPage, ours.extraId)).not.toContain(answer.sent.link.split("/c/")[1]);
    expect(await show(JobPage, ours.jobId)).toContain("Link made, not opened yet");
  });

  it("prints the answer from the record, and says so when there is none", async () => {
    expect(await actions.saveOrder(ours.extraId, { version: 1, status: "not_sent", savedAt: null }, form({ title: "Relocate", scope: "Move them.", amount: "1,850" }))).toHaveProperty("done");
    expect(await show(OrderPage, ours.extraId)).toContain("Sam Ortiz has not answered yet.");
    const { token } = must(await sendExtra(t.app, ours.actor, ours.extraId, false, new Date()));
    must(await answerConfirmation(t.app, token, { answer: "confirmed", name: "Samuel Ortiz", reason: "", ip: "x", browser: "x" }, new Date()));
    const html = await show(OrderPage, ours.extraId);
    expect(html).toContain("Samuel Ortiz");
    expect(html).toContain("$1,850");
    expect(html).not.toContain("changed after this was saved");
    expect((await getChangeOrder(t.app, ours.actor, ours.extraId))!.cents).toBe(185_000);
  });

  it("shows the change order before it is saved, and holds printing until then", async () => {
    const html = await show(OrderPage, ours.extraId);
    expect(html).toContain("No title yet");
    expect(html).toContain("Not saved yet");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Print or save PDF/);
  });

  it("puts a dispute and its reason in front of the office", async () => {
    const { token } = must(await sendExtra(t.app, ours.actor, ours.extraId, false, new Date()));
    const no = { answer: "disputed" as const, name: "Samuel Ortiz", reason: "I said 10, not 12", ip: "x", browser: "x" };
    must(await answerConfirmation(t.app, token, no, new Date()));
    expect(await show(CorrectPage, ours.extraId)).toContain("I said 10, not 12");
    const jobs = renderToStaticMarkup(await JobsPage());
    expect(jobs).toContain("Needs you");
    expect(jobs).toContain("Correct the request");
  });

  it("shows when notice is due until it is marked sent", async () => {
    const { name, gcId, trade, timeZone } = (await getJob(t.app, ours.actor, ours.jobId))!;
    must(await updateJob(t.app, ours.actor, ours.jobId, { name, gcId, trade, timeZone, noticeDays: null }, { name, gcId, trade, timeZone, noticeDays: 2 }));
    expect(await show(ExtraPage, ours.extraId)).toMatch(/Notice due [A-Z]/);
    expect(renderToStaticMarkup(await JobsPage())).toMatch(/Notice due [A-Z]/);
    expect(await actions.setNotice(ours.extraId, form({ day: "2999-01-01" }))).toMatchObject({ field: "day" });
    expect(await actions.setNotice(ours.extraId, form({ day: "2026-12-31" }))).toBeNull();
    expect(await show(JobPage, ours.jobId)).toContain("notice days from none to 2");
    expect(await show(ExtraPage, ours.extraId)).toContain("You marked written notice as sent on");
    expect(renderToStaticMarkup(await JobsPage())).not.toContain("Notice due");
  });

  it("asks again for an amount it cannot read, and for what is missing", async () => {
    expect(await actions.addEntry(ours.extraId, form({ kind: "paid", amount: "ten", dated: "2027-01-02" }))).toMatchObject({ field: "amount" });
    expect(await actions.saveOrder(ours.extraId, { version: 1, status: "not_sent", savedAt: null }, form({ title: "", scope: "x", amount: "" }))).toMatchObject({ field: "title" });
    expect(await actions.logFromOffice(ours.jobId, form({ request: "x", askedBy: " " }))).toMatchObject({ field: "askedBy" });
  });

  it("drafts from the template without a key, and never says who agreed", async () => {
    expect(await actions.writeWording(ours.extraId)).toMatchObject({ source: "template", title: lights.request });
  });

  it("shows no way to change a voided extra", async () => {
    expect(await actions.voidWithReason(ours.extraId, { version: 1, status: "not_sent" }, form({ reason: "Logged twice" }))).toBeNull();
    expect((await getExtra(t.app, ours.actor, ours.extraId))!.extra.status).toBe("void");
    const html = await show(ExtraPage, ours.extraId);
    expect(html).toContain("Logged twice");
    expect(html.match(/<main[\s\S]*<\/main>/)![0]).not.toContain("<form");
    expect(await outcome(CorrectPage(props(ours.extraId)))).toMatch(/404/);
  });

  it("prints a voided change order as void, with the answer it had", async () => {
    await actions.saveOrder(ours.extraId, { version: 1, status: "not_sent", savedAt: null }, form({ title: "Relocate", scope: "Move them.", amount: "" }));
    const { token } = must(await sendExtra(t.app, ours.actor, ours.extraId, false, new Date()));
    must(await answerConfirmation(t.app, token, { answer: "confirmed", name: "Samuel Ortiz", reason: "", ip: "x", browser: "x" }, new Date()));
    await actions.voidWithReason(ours.extraId, { version: 1, status: "confirmed" }, form({ reason: "Logged twice" }));
    const html = await show(OrderPage, ours.extraId);
    expect(html).toContain("Logged twice");
    expect(html).toContain("Samuel Ortiz");
    expect(html).not.toContain("has not answered yet");
  });

  it("says when the office reworded what the foreman wrote", async () => {
    expect(await show(ExtraPage, ours.extraId)).not.toContain("Corrected by the office");
    await outcome(actions.correctRequest(ours.extraId, 1, form({ ...lights, request: "Move 14" } as never)));
    expect(await show(ExtraPage, ours.extraId)).toContain("Corrected by the office");
  });

  it("downloads as a file nobody else keeps", async () => {
    const res = await download();
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="extras-[\d-]+\.csv"$/);
    expect(await res.text()).toContain("Sam Ortiz");
  });
});
