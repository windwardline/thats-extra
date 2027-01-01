import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { giveAnswer, opened } from "@/app/(link)/c/[token]/actions";
import ConfirmPage from "@/app/(link)/c/[token]/page";
import { logExtra, resend } from "@/app/(link)/j/[token]/actions";
import CrewPage from "@/app/(link)/j/[token]/page";
import * as layout from "@/app/(link)/layout";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import { newToken } from "@/lib/extras/links";
import { createCompany } from "@/lib/office/companies";
import { getExtra, listExtras, makeCrewLink } from "@/lib/office/extras";
import { addGc } from "@/lib/office/gcs";
import { addJob, setJobClosed } from "@/lib/office/jobs";
import { inviteFromOwner } from "@/lib/office/people";
import type { OfficeActor, OwnerActor, Result } from "@/lib/office/result";

/** One phone: its cookies, address and browser. */
const phone = vi.hoisted(() => ({ jar: new Map<string, string>(), ip: "198.51.100.1", db: undefined as unknown }));
vi.mock("@/lib/db/client", async (original) => ({
  ...(await original<typeof import("@/lib/db/client")>()),
  getDb: () => phone.db,
}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: (k: string, v: string) => phone.jar.set(k, v), has: (k: string) => phone.jar.has(k) }),
  headers: async () => new Headers({ "x-real-ip": phone.ip, "user-agent": "Test phone" }),
}));

const owner: OwnerActor = { kind: "owner", email: "owner@example.com" };
const must = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.reason);
  return r.value;
};
let t: TestDb;
let actor: OfficeActor;
let jobId: string;
let crew: string;

beforeAll(async () => {
  t = await createTestDb();
}, 60_000);
afterAll(() => t?.close());
beforeEach(async () => {
  phone.db = t.app;
  phone.jar = new Map();
  phone.ip = `198.51.100.${Math.ceil(Math.random() * 250)}`;
  const companyId = randomUUID();
  const email = `${companyId}@example.com`;
  must(await createCompany(t.app, owner, { id: companyId, name: "Tidewater" }));
  const user = must(await inviteFromOwner(t.app, owner, companyId, email, []));
  actor = { kind: "office", email, userId: user.id, companyId };
  const gcId = must(await addGc(t.app, actor, "Harbor")).id;
  jobId = must(await addJob(t.app, actor, randomUUID(), { name: "Midtown", gcId, trade: "hvac", timeZone: "America/New_York", noticeDays: null })).id;
  crew = must(await makeCrewLink(t.app, actor, jobId, false)).token;
});

const form = (fields: Record<string, string> = {}) => {
  const data = new FormData();
  const all = { id: randomUUID(), request: "Drop the duct", askedBy: "Lena Ortiz", loggedBy: "Ray", location: "", labor: "18 hours", material: "", ...fields };
  for (const [name, value] of Object.entries(all)) data.set(name, value);
  return data;
};
const props = (token: string) => ({ params: Promise.resolve({ token }) });
const show = async (Page: (p: ReturnType<typeof props>) => Promise<React.ReactElement>, token: string) =>
  renderToStaticMarkup(await Page(props(token)));
async function send(fields?: Record<string, string>) {
  const answer = await logExtra(crew, form(fields));
  if (!answer || !("sent" in answer)) throw new Error(JSON.stringify(answer));
  return { ...answer.sent, token: answer.sent.link.split("/c/")[1] };
}
const yes = { answer: "confirmed" as const, name: "Lena Ortiz", reason: "" };
const otherPhone = () => {
  phone.jar = new Map();
};

describe("link pages", () => {
  it("are kept out of search engines, and never pass their address on", () => {
    expect(layout.metadata.robots).toEqual({ index: false, follow: false });
    expect(layout.metadata.referrer).toBe("no-referrer");
    expect(layout.dynamic).toBe("force-dynamic");
  });

  it("take an extra from the foreman's phone to the superintendent's answer", async () => {
    const { token, message } = await send();
    expect(message).toContain('please confirm you asked for this on Midtown: "Drop the duct"');
    otherPhone();
    const asked = await show(ConfirmPage, token);
    expect(asked).toContain("Yes, I asked for this");
    // The record says "the name they typed", so the page leaves it to them.
    expect(asked).toMatch(/<input[^>]*id="answer-name"(?![^>]*value=)[^>]*>/);
    expect(asked).toContain("does not approve a price");
    expect(asked).not.toContain("18 hours");
    expect(await giveAnswer(token, yes)).toMatchObject({ receipt: { answer: "confirmed", name: "Lena Ortiz" } });
    const after = await show(ConfirmPage, token);
    expect(after).toContain("Your answer is recorded");
    expect(after).not.toContain("<button");
    const [extra] = await listExtras(t.app, actor, jobId);
    expect((await getExtra(t.app, actor, extra.id))!.answers[0]).toMatchObject({ ip: phone.ip, browser: "Test phone" });
  });

  it("the phone that sent a link cannot answer it or count as opening it", async () => {
    const { token } = await send();
    const html = await show(ConfirmPage, token);
    expect(html).toContain("This phone sent the link");
    expect(html).not.toContain("<button");
    await opened(token);
    expect(await giveAnswer(token, yes)).toEqual({ error: expect.stringContaining("sent the link") });
    expect((await listExtras(t.app, actor, jobId))[0]).toMatchObject({ status: "waiting", openedAt: null });
  });

  it("ask for a name, and for a reason when it isn't right", async () => {
    const { token } = await send();
    otherPhone();
    expect(await giveAnswer(token, { ...yes, name: " " })).toMatchObject({ field: "name" });
    expect(await giveAnswer(token, { ...yes, answer: "disputed" })).toMatchObject({ field: "reason" });
  });

  it("give a dead link one plain answer, whatever it was", async () => {
    const { token, id } = await send();
    await resend(crew, id, "Ray");
    otherPhone();
    expect(await show(ConfirmPage, token)).toContain("This link has stopped.");
    expect(await giveAnswer(token, yes)).toEqual({ error: expect.stringContaining("Ask for a new one") });
    const missing = await show(ConfirmPage, newToken());
    expect(missing).toContain("doesn’t work");
    expect(await show(ConfirmPage, "x")).toBe(missing);
    expect(await show(CrewPage, "x")).toBe(await show(CrewPage, newToken()));
  });

  it("the crew sees the job's extras but not the office's notes", async () => {
    await send();
    const html = await show(CrewPage, crew);
    expect(html).toContain("Drop the duct");
    expect(html).toContain("Link made, not opened yet");
    expect(html).not.toContain("18 hours");
  });

  it("a closed job shows its crew nothing", async () => {
    await send();
    must(await setJobClosed(t.app, actor, jobId, true));
    const html = await show(CrewPage, crew);
    expect(html).toContain("taking extras right now");
    expect(html).not.toContain("Drop the duct");
    expect(await logExtra(crew, form())).toHaveProperty("error");
  });

  it("stop one visitor trying links over and over", async () => {
    const { token } = await send();
    otherPhone();
    phone.ip = "203.0.113.77";
    for (let i = 0; i < 60; i++) await giveAnswer(newToken(), yes);
    expect(await giveAnswer(token, yes)).toEqual({ error: expect.stringContaining("Too many tries") });
    phone.ip = "203.0.113.78";
    expect(await giveAnswer(token, yes)).toHaveProperty("receipt");
  });
});
