import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import { asCompany, asLink } from "@/lib/db/scope";
import { answerConfirmation, markOpened, viewConfirmation } from "@/lib/extras/confirm";
import { crewView, logFromCrew, resendFromCrew } from "@/lib/extras/crew";
import { STATEMENT, type ExtraInput } from "@/lib/extras/extras";
import { fingerprint, newToken } from "@/lib/extras/links";
import { readDollars } from "@/lib/money";
import { addBilling, exportRows, listBilling, strikeBilling, summarizeJobs, totals, billingStatus } from "@/lib/office/billing";
import { getChangeOrder, isOutOfDate, saveChangeOrder } from "@/lib/office/change-orders";
import { createCompany, setSuspended } from "@/lib/office/companies";
import { toCsv } from "@/lib/office/export";
import { crewLinkSince, getExtra, listExtras, logExtra, makeCrewLink, markNotice, reviseExtra, saveNotes, sendExtra, voidExtra } from "@/lib/office/extras";
import { describe as describeLine } from "@/lib/office/history";
import { addGc } from "@/lib/office/gcs";
import { addJob, setJobClosed, updateJob } from "@/lib/office/jobs";
import { inviteFromOwner } from "@/lib/office/people";
import type { OfficeActor, OwnerActor, Result } from "@/lib/office/result";

const owner: OwnerActor = { kind: "owner", email: "owner@example.com" };
const NOW = new Date("2026-12-31T19:06:00Z");
const DAY = 86_400_000;
const later = (days: number) => new Date(NOW.getTime() + days * DAY);
const lights: ExtraInput = {
  request: "Move 12 fixtures 6 ft to match the new ceiling grid",
  askedBy: "Sam Ortiz",
  location: "Level 3, open office",
  loggedBy: "Dana Reyes",
  labor: "2 electricians, 6 hours",
  material: "140 ft MC cable",
  started: false,
};
const yes = { answer: "confirmed" as const, name: "Sam Ortiz", reason: "", ip: "203.0.113.9", browser: "Phone" };

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);
afterAll(() => t?.close());

function must<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`refused: ${result.reason}`);
  return result.value;
}

async function company() {
  const companyId = randomUUID();
  const email = `${companyId}@example.com`;
  must(await createCompany(t.app, owner, { id: companyId, name: "Test Electric" }));
  const user = must(await inviteFromOwner(t.app, owner, companyId, email, []));
  const actor: OfficeActor = { kind: "office", email, userId: user.id, companyId };
  const gc = must(await addGc(t.app, actor, "Harbor Builders"));
  const job = async (name: string) => {
    const made = must(await addJob(t.app, actor, randomUUID(), { name, gcId: gc.id, trade: "electrical", timeZone: "America/New_York", noticeDays: null }));
    return { ...made, crew: must(await makeCrewLink(t.app, actor, made.id, null)).token };
  };
  return { actor, job };
}
const kinds = async (actor: OfficeActor, id: string) => (await getExtra(t.app, actor, id))!.history.map((h) => h.kind);

describe("from the ask to the answer", () => {
  it("logs an extra, gets it confirmed, and keeps exactly what was shown", async () => {
    const { actor, job } = await company();
    const midtown = await job("Midtown");
    const sent = must(await logFromCrew(t.app, midtown.crew, randomUUID(), lights, NOW));
    expect(sent.extra).toMatchObject({ number: 1, version: 1, status: "waiting" });

    const open = await viewConfirmation(t.app, sent.token, NOW);
    expect(open).toMatchObject({ state: "open", shown: { company: "Test Electric", job: "Midtown", request: lights.request, statement: STATEMENT } });
    // The GC never sees the company's own notes.
    expect(JSON.stringify(open)).not.toMatch(/electricians|MC cable/);

    expect(must(await answerConfirmation(t.app, sent.token, yes, NOW))).toMatchObject({ answer: "confirmed", name: "Sam Ortiz" });
    const { extra, answers } = (await getExtra(t.app, actor, sent.extra.id))!;
    expect(extra).toMatchObject({ status: "confirmed", answeredName: "Sam Ortiz" });
    expect(answers).toMatchObject([{ version: 1, ip: "203.0.113.9", browser: "Phone" }]);
    expect(await kinds(actor, extra.id)).toEqual(["extra_logged", "link_created", "extra_answered"]);
  });

  it("answers once: a second answer changes nothing and shows the first", async () => {
    const { actor, job } = await company();
    const sent = must(await logFromCrew(t.app, (await job("One")).crew, randomUUID(), lights, NOW));
    must(await answerConfirmation(t.app, sent.token, yes, NOW));
    const again = await answerConfirmation(t.app, sent.token, { ...yes, answer: "disputed", reason: "No", name: "Other" }, later(1));
    expect(again).toMatchObject({ ok: true, value: { answer: "confirmed", name: "Sam Ortiz" } });
    expect((await kinds(actor, sent.extra.id)).filter((k) => k === "extra_answered")).toHaveLength(1);
    expect(await sendExtra(t.app, actor, sent.extra.id, sent.extra.linkMadeAt, NOW)).toEqual({ ok: false, reason: "answered" });
  });

  it("needs a reason to dispute, and a name to answer", async () => {
    const { job } = await company();
    const sent = must(await logFromCrew(t.app, (await job("One")).crew, randomUUID(), lights, NOW));
    const bad = { ok: false, reason: "invalid" };
    expect(await answerConfirmation(t.app, sent.token, { ...yes, answer: "disputed" }, NOW)).toEqual(bad);
    expect(await answerConfirmation(t.app, sent.token, { ...yes, name: "  " }, NOW)).toEqual(bad);
    const no = must(await answerConfirmation(t.app, sent.token, { ...yes, answer: "disputed", reason: "Ask Pat" }, NOW));
    expect(no).toMatchObject({ answer: "disputed", reason: "Ask Pat" });
  });

  it("notes the first opening only, and never after an answer", async () => {
    const { actor, job } = await company();
    const sent = must(await logFromCrew(t.app, (await job("One")).crew, randomUUID(), lights, NOW));
    await viewConfirmation(t.app, sent.token, NOW);
    expect(await kinds(actor, sent.extra.id)).not.toContain("link_opened");
    await markOpened(t.app, sent.token, NOW);
    await markOpened(t.app, sent.token, later(1));
    expect((await kinds(actor, sent.extra.id)).filter((k) => k === "link_opened")).toHaveLength(1);
  });

  it("a retry after a lost answer adds one extra", async () => {
    const { actor, job } = await company();
    const one = await job("One");
    const id = randomUUID();
    must(await logFromCrew(t.app, one.crew, id, lights, NOW));
    must(await logFromCrew(t.app, one.crew, id, lights, NOW));
    expect((await crewView(t.app, one.crew))!.extras).toHaveLength(1);
    expect((await kinds(actor, id)).filter((k) => k === "extra_logged")).toHaveLength(1);
    // A changed retry is never called saved, whichever part changed.
    for (const changed of [{ request: "Other" }, { location: "Level 4" }, { labor: "9 hours" }, { material: "" }, { started: true }]) {
      const retry = await logFromCrew(t.app, one.crew, id, { ...lights, ...changed }, NOW);
      expect(retry, JSON.stringify(changed)).toEqual({ ok: false, reason: "already_added" });
    }
  });

  it("the database refuses to rewrite an answer, or what was shown for it", async () => {
    const { actor, job } = await company();
    const sent = must(await logFromCrew(t.app, (await job("One")).crew, randomUUID(), lights, NOW));
    const rewrite = (set: string) =>
      asCompany(t.app, actor.companyId, (tx) =>
        tx.query(`update confirmations set ${set} where company_id = $1 and extra_id = $2`, [actor.companyId, sent.extra.id]),
      );
    await expect(rewrite("shown = '{}'")).rejects.toThrow(/cannot be changed/);
    must(await answerConfirmation(t.app, sent.token, yes, NOW));
    for (const set of ["answer = 'disputed', reason = 'No'", "answered_name = 'Other'", "answered_at = now()", "ip = ''", "answer = null, answered_at = null, answered_name = null"]) {
      await expect(rewrite(set), set).rejects.toThrow(/cannot be changed/);
    }
    await rewrite("revoked_at = clock_timestamp()");
  });
});

describe("links that stop working", () => {
  it("expire after 30 days, and take the receipt with them", async () => {
    const { job } = await company();
    const crew = (await job("One")).crew;
    const sent = must(await logFromCrew(t.app, crew, randomUUID(), lights, NOW));
    expect((await viewConfirmation(t.app, sent.token, later(29.9))).state).toBe("open");
    expect((await viewConfirmation(t.app, sent.token, later(30))).state).toBe("expired");
    expect(await answerConfirmation(t.app, sent.token, yes, later(30))).toEqual({ ok: false, reason: "not_found" });
    const again = must(await resendFromCrew(t.app, crew, sent.extra.id, "Dana", later(30)));
    expect((await viewConfirmation(t.app, again.token, later(31))).state).toBe("open");
  });

  it("sending again stops the old link", async () => {
    const { job } = await company();
    const crew = (await job("One")).crew;
    const first = must(await logFromCrew(t.app, crew, randomUUID(), lights, NOW));
    must(await resendFromCrew(t.app, crew, first.extra.id, "Dana", NOW));
    expect((await viewConfirmation(t.app, first.token, NOW)).state).toBe("replaced");
    expect(await answerConfirmation(t.app, first.token, yes, NOW)).toEqual({ ok: false, reason: "not_found" });
  });

  it("a replaced crew link looks like one that never existed", async () => {
    const { actor, job } = await company();
    const one = await job("One");
    must(await makeCrewLink(t.app, actor, one.id, await crewLinkSince(t.app, actor, one.id)));
    expect(await crewView(t.app, one.crew)).toBeNull();
    expect(await crewView(t.app, newToken())).toBeNull();
    expect(await crewView(t.app, "../../etc")).toBeNull();
    expect(await logFromCrew(t.app, one.crew, randomUUID(), lights, NOW)).toEqual({ ok: false, reason: "not_found" });
  });

  it("closing the job or pausing the company stops the crew, not the superintendent", async () => {
    const { actor, job } = await company();
    const one = await job("One");
    const sent = must(await logFromCrew(t.app, one.crew, randomUUID(), lights, NOW));
    must(await setJobClosed(t.app, actor, one.id, true));
    expect(await crewView(t.app, one.crew)).toMatchObject({ job: { open: false }, extras: [] });
    expect(await logFromCrew(t.app, one.crew, randomUUID(), lights, NOW)).toEqual({ ok: false, reason: "closed" });
    must(await setJobClosed(t.app, actor, one.id, false));
    must(await setSuspended(t.app, owner, actor.companyId, true));
    expect(await logFromCrew(t.app, one.crew, randomUUID(), lights, NOW)).toEqual({ ok: false, reason: "closed" });
    expect((await answerConfirmation(t.app, sent.token, yes, NOW)).ok).toBe(true);
  });
});

describe("what a link can reach", () => {
  it("a crew link cannot resend another job's extra, in this company or another", async () => {
    const a = await company();
    const b = await company();
    const one = await a.job("One");
    for (const other of [await a.job("Two"), await b.job("Three")]) {
      const theirs = must(await logFromCrew(t.app, other.crew, randomUUID(), lights, NOW));
      expect(await resendFromCrew(t.app, one.crew, theirs.extra.id, "Dana", NOW)).toEqual({ ok: false, reason: "not_found" });
      expect(await logFromCrew(t.app, one.crew, theirs.extra.id, lights, NOW)).toMatchObject({ ok: false });
      expect((await viewConfirmation(t.app, theirs.token, NOW)).state).toBe("open");
    }
    expect((await crewView(t.app, one.crew))!.extras).toEqual([]);
  });

  it("the database shows a link holder that one link and nothing else", async () => {
    const { job } = await company();
    const one = await job("One");
    must(await logFromCrew(t.app, one.crew, randomUUID(), lights, NOW));
    for (const [table, count] of [["crew_links", 1], ["confirmations", 0], ["extras", 0], ["jobs", 0], ["companies", 0]] as const) {
      const rows = await asLink(t.app, fingerprint(one.crew), (tx) => tx.query(`select 1 from ${table}`));
      expect(rows, table).toHaveLength(count);
    }
  });

  it("no link is kept, only its fingerprint", async () => {
    const { job } = await company();
    const one = await job("One");
    const sent = must(await logFromCrew(t.app, one.crew, randomUUID(), lights, NOW));
    const dump = await t.admin.transaction(async (tx) =>
      JSON.stringify([await tx.query("select * from crew_links"), await tx.query("select * from confirmations"), await tx.query("select * from events")]),
    );
    expect(dump).toContain(fingerprint(sent.token));
    for (const token of [one.crew, sent.token]) expect(dump).not.toContain(token);
  });
});

describe("the office", () => {
  it("corrects a request as a new version that has to be confirmed again", async () => {
    const { actor, job } = await company();
    const sent = must(await logFromCrew(t.app, (await job("One")).crew, randomUUID(), lights, NOW));
    must(await answerConfirmation(t.app, sent.token, yes, NOW));
    const next = must(await reviseExtra(t.app, actor, sent.extra.id, 1, { ...lights, request: "Move 14 fixtures" }));
    expect(next).toMatchObject({ version: 2, status: "not_sent", answeredAt: null });
    const { history, answers } = (await getExtra(t.app, actor, sent.extra.id))!;
    expect(history.at(-1)).toMatchObject({ kind: "extra_revised", detail: { from: { request: lights.request } } });
    expect(answers).toHaveLength(1);
    // They keep the receipt for what they agreed to.
    expect((await viewConfirmation(t.app, sent.token, NOW)).state).toBe("answered");
    expect((await sendExtra(t.app, actor, sent.extra.id, sent.extra.linkMadeAt, NOW)).ok).toBe(true);
  });

  it("one correction does not undo another made while the page was open", async () => {
    const { actor, job } = await company();
    const { id } = must(await logExtra(t.app, actor, (await job("One")).id, randomUUID(), lights));
    const fourteen = { ...lights, request: "Move 14" };
    must(await reviseExtra(t.app, actor, id, 1, fourteen));
    expect(await reviseExtra(t.app, actor, id, 1, { ...lights, request: "Move 13" })).toEqual({ ok: false, reason: "changed" });
    // The same correction sent twice, after a lost answer, is one correction.
    expect(must(await reviseExtra(t.app, actor, id, 1, fourteen))).toMatchObject({ version: 2, request: "Move 14" });
  });

  it("the history shows everything a correction replaced", async () => {
    const { actor, job } = await company();
    const { id } = must(await logExtra(t.app, actor, (await job("One")).id, randomUUID(), lights));
    must(await reviseExtra(t.app, actor, id, 1, { ...lights, askedBy: "Pat Lee", location: "" }));
    const line = describeLine((await getExtra(t.app, actor, id))!.history.at(-1)!);
    expect(line).toContain("Sam Ortiz");
    expect(line).toContain("Level 3, open office");
  });

  it("saving the same wording is not a new version", async () => {
    const { actor, job } = await company();
    const sent = must(await logFromCrew(t.app, (await job("One")).crew, randomUUID(), lights, NOW));
    expect(must(await reviseExtra(t.app, actor, sent.extra.id, 1, lights))).toMatchObject({ version: 1, status: "waiting" });
  });

  it("changes job notes without touching the answer", async () => {
    const { actor, job } = await company();
    const sent = must(await logFromCrew(t.app, (await job("One")).crew, randomUUID(), lights, NOW));
    must(await answerConfirmation(t.app, sent.token, yes, NOW));
    const saved = must(await saveNotes(t.app, actor, sent.extra.id, sent.extra, { labor: "9 hours", material: "", started: true }));
    expect(saved).toMatchObject({ labor: "9 hours", status: "confirmed", version: 1 });
  });

  it("refuses job notes from a page that missed someone else's, and keeps the first", async () => {
    const { actor, job } = await company();
    const extra = must(await logExtra(t.app, actor, (await job("One")).id, randomUUID(), lights));
    const first = { labor: "9 hours", material: "", started: true };
    must(await saveNotes(t.app, actor, extra.id, extra, first));
    must(await saveNotes(t.app, actor, extra.id, extra, first));
    expect(await saveNotes(t.app, actor, extra.id, extra, { ...first, material: "Two fixtures" })).toEqual({ ok: false, reason: "changed" });
    expect((await getExtra(t.app, actor, extra.id))?.extra).toMatchObject(first);
    must(await saveNotes(t.app, actor, extra.id, { ...first, labor: " 9 hours\r\n" }, { ...first, material: "Two fixtures" }));
  });

  it("voids an extra, which stops its link and every later change", async () => {
    const { actor, job } = await company();
    const one = await job("One");
    const sent = must(await logFromCrew(t.app, one.crew, randomUUID(), lights, NOW));
    must(await voidExtra(t.app, actor, sent.extra.id, sent.extra, "Logged twice"));
    expect((await viewConfirmation(t.app, sent.token, NOW)).state).toBe("replaced");
    const refused = { ok: false, reason: "void" };
    expect(await resendFromCrew(t.app, one.crew, sent.extra.id, "Dana", NOW)).toEqual(refused);
    expect(await reviseExtra(t.app, actor, sent.extra.id, 1, { ...lights, request: "x" })).toEqual(refused);
    expect(await addBilling(t.app, actor, sent.extra.id, randomUUID(), { kind: "paid", cents: 1, dated: "2026-12-31", note: "" })).toEqual(refused);
  });

  it("does not void an extra that was answered after the page was opened", async () => {
    const { actor, job } = await company();
    const sent = must(await logFromCrew(t.app, (await job("One")).crew, randomUUID(), lights, NOW));
    must(await answerConfirmation(t.app, sent.token, yes, NOW));
    expect(await voidExtra(t.app, actor, sent.extra.id, sent.extra, "No answer")).toEqual({ ok: false, reason: "changed" });
    expect((await getExtra(t.app, actor, sent.extra.id))?.extra.status).toBe("confirmed");
  });

  it("does not stop a link the page did not show", async () => {
    const { actor, job } = await company();
    const one = await job("One");
    const { id } = must(await logExtra(t.app, actor, one.id, randomUUID(), lights));
    const first = must(await sendExtra(t.app, actor, id, null, NOW));
    const refused = { ok: false, reason: "changed" };
    expect(await sendExtra(t.app, actor, id, null, NOW)).toEqual(refused);
    expect((await viewConfirmation(t.app, first.token, NOW)).state).toBe("open");
    expect(await makeCrewLink(t.app, actor, one.id, null)).toEqual(refused);
    must(await logFromCrew(t.app, one.crew, randomUUID(), lights, NOW));

    // Two pages show the first link. The second to replace it would stop the new one.
    const second = must(await sendExtra(t.app, actor, id, first.extra.linkMadeAt, NOW));
    expect(await sendExtra(t.app, actor, id, first.extra.linkMadeAt, NOW)).toEqual(refused);
    expect((await viewConfirmation(t.app, second.token, NOW)).state).toBe("open");
    const since = await crewLinkSince(t.app, actor, one.id);
    must(await makeCrewLink(t.app, actor, one.id, since));
    expect(await makeCrewLink(t.app, actor, one.id, since)).toEqual(refused);
  });

  it("numbers extras within a job", async () => {
    const { actor, job } = await company();
    const [one, two] = [await job("One"), await job("Two")];
    const log = async (id: string) => must(await logExtra(t.app, actor, id, randomUUID(), lights)).number;
    expect([await log(one.id), await log(one.id), await log(two.id)]).toEqual([1, 2, 1]);
  });
});

describe("billing", () => {
  it("reads amounts the way people type them", () => {
    expect(["$1,250.50", "1250", " 40.5 ", "0"].map(readDollars)).toEqual([125_050, 125_000, 4_050, 0]);
    expect(["", "-5", "1.234", "ten", "1e5", "12345678901"].map(readDollars)).toEqual([null, null, null, null, null, null]);
  });

  it("adds up the newest submitted and approved amounts and every payment", async () => {
    const { actor, job } = await company();
    const one = await job("One");
    const extra = must(await logExtra(t.app, actor, one.id, randomUUID(), lights));
    const add = async (kind: "submitted" | "approved" | "paid", cents: number, dated: string, id: string = randomUUID()) => {
      must(await addBilling(t.app, actor, extra.id, id, { kind, cents, dated, note: "" }));
      return id;
    };
    await add("submitted", 100_000, "2027-01-02");
    await add("submitted", 90_000, "2027-01-05");
    await add("approved", 85_000, "2027-01-09");
    await add("paid", 40_000, "2027-02-01");
    const last = await add("paid", 45_000, "2027-03-01");
    await add("paid", 45_000, "2027-03-01", last);
    const changed = { kind: "paid" as const, cents: 46_000, dated: "2027-03-01", note: "" };
    expect(await addBilling(t.app, actor, extra.id, last, changed)).toEqual({ ok: false, reason: "already_added" });
    const entries = await listBilling(t.app, actor, extra.id);
    expect(entries).toHaveLength(5);
    const money = { submitted: 90_000, approved: 85_000, paid: 85_000 };
    expect(totals(entries)).toEqual(money);
    expect(billingStatus(entries)).toBe("paid");
    // The job list adds up in the database, and has to agree.
    expect(await summarizeJobs(t.app, actor)).toEqual([{ jobId: one.id, notSent: 1, waiting: 0, confirmed: 0, disputed: 0, voided: 0, ...money }]);

    must(await strikeBilling(t.app, actor, extra.id, last));
    const after = await listBilling(t.app, actor, extra.id);
    expect(after).toHaveLength(5);
    expect(totals(after).paid).toBe(40_000);
    expect((await summarizeJobs(t.app, actor))[0].paid).toBe(40_000);
  });

  it("exports a spreadsheet that runs nothing", async () => {
    const { actor, job } = await company();
    const one = await job("One");
    const extra = must(await logExtra(t.app, actor, one.id, randomUUID(), { ...lights, request: '=HYPERLINK("http://x"),\n"hi"' }));
    must(await addBilling(t.app, actor, extra.id, randomUUID(), { kind: "submitted", cents: 125_050, dated: "2027-01-02", note: "" }));
    const csv = toCsv(await exportRows(t.app, actor));
    expect(csv).toContain(`"'=HYPERLINK(""http://x""),\n""hi"""`);
    expect(csv).toContain("submitted,1250.50,,");
    expect(csv).toContain("not sent");
    // A voided extra keeps its row, but the amounts still add up to the page's.
    must(await voidExtra(t.app, actor, extra.id, extra, "Twice"));
    expect(toCsv(await exportRows(t.app, actor))).not.toContain("1250.50");
  });
});

describe("written notice", () => {
  it("takes a day up to today on the job, once, and can be taken back", async () => {
    const { actor, job } = await company();
    const one = await job("One");
    must(await updateJob(t.app, actor, one.id, one, { name: one.name, gcId: one.gcId, trade: one.trade, timeZone: one.timeZone, noticeDays: 7 }));
    const { id } = must(await logExtra(t.app, actor, one.id, randomUUID(), lights));
    expect((await listExtras(t.app, actor, one.id))[0]).toMatchObject({ noticeDays: 7, noticeSentOn: null, job: "One", priced: null });

    // 3 AM in London is still the evening before in New York.
    const late = new Date("2027-01-06T03:00:00Z");
    for (const day of ["2027-01-06", "soon"]) {
      expect(await markNotice(t.app, actor, id, null, day, late)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(must(await markNotice(t.app, actor, id, null, "2027-01-05", late)).noticeSentOn).toBe("2027-01-05");
    must(await markNotice(t.app, actor, id, null, "2027-01-05", later(20)));
    expect((await kinds(actor, id)).filter((k) => k === "notice_sent")).toHaveLength(1);
    expect(describeLine((await getExtra(t.app, actor, id))!.history.at(-1)!)).toBe("Marked notice as sent, Jan 5, 2027");
    expect(toCsv(await exportRows(t.app, actor))).toContain("2027-01-05");

    expect(must(await markNotice(t.app, actor, id, "2027-01-05", null, late)).noticeSentOn).toBeNull();
    expect((await kinds(actor, id)).at(-1)).toBe("notice_cleared");

    must(await voidExtra(t.app, actor, id, { version: 1, status: "not_sent" }, "Logged twice"));
    expect(await markNotice(t.app, actor, id, null, "2027-01-05", late)).toEqual({ ok: false, reason: "void" });
  });

  it("is not replaced or taken back from a page that shows another date", async () => {
    const { actor, job } = await company();
    const { id } = must(await logExtra(t.app, actor, (await job("One")).id, randomUUID(), lights));
    must(await markNotice(t.app, actor, id, null, "2027-01-02", later(20)));
    const refused = { ok: false, reason: "changed" };
    expect(await markNotice(t.app, actor, id, null, "2027-01-03", later(20))).toEqual(refused);
    expect(await markNotice(t.app, actor, id, "2027-01-01", null, later(20))).toEqual(refused);
    expect((await getExtra(t.app, actor, id))?.extra.noticeSentOn).toBe("2027-01-02");
  });

  it("refuses a number of days no contract would have", async () => {
    const { actor, job } = await company();
    const { name, gcId, trade, timeZone, id } = await job("One");
    for (const noticeDays of [0, 121, 2.5]) {
      expect(await updateJob(t.app, actor, id, { name, gcId, trade, timeZone, noticeDays: null }, { name, gcId, trade, timeZone, noticeDays })).toEqual({ ok: false, reason: "invalid" });
    }
  });
});

describe("the change order", () => {
  it("goes out of date when the request is corrected or disputed, not when it is confirmed", async () => {
    const { actor, job } = await company();
    const crew = (await job("One")).crew;
    const sent = must(await logFromCrew(t.app, crew, randomUUID(), lights, NOW));
    const id = sent.extra.id;
    const order = { title: "Relocate fixtures", scope: "Move 12.", labor: "", material: "", schedule: "", cents: 90_000 };
    const stale = async () => isOutOfDate((await getChangeOrder(t.app, actor, id))!, (await getExtra(t.app, actor, id))!.extra);
    const savedAt = async () => (await getChangeOrder(t.app, actor, id))!.updatedAt.getTime();
    expect(await getChangeOrder(t.app, actor, id)).toBeNull();
    must(await saveChangeOrder(t.app, actor, id, { version: 1, status: "waiting", savedAt: null }, order));
    must(await answerConfirmation(t.app, sent.token, yes, NOW));
    expect(await stale()).toBe(false);
    must(await reviseExtra(t.app, actor, id, 1, { ...lights, request: "Move 14" }));
    expect(await stale()).toBe(true);
    // Saved from a page opened before the correction: kept, and still marked.
    must(await saveChangeOrder(t.app, actor, id, { version: 1, status: "confirmed", savedAt: await savedAt() }, order));
    expect(await stale()).toBe(true);
    must(await saveChangeOrder(t.app, actor, id, { version: 2, status: "not_sent", savedAt: await savedAt() }, order));
    expect(await stale()).toBe(false);
    const next = must(await sendExtra(t.app, actor, id, null, NOW));
    must(await answerConfirmation(t.app, next.token, { ...yes, answer: "disputed", reason: "No" }, NOW));
    expect(await stale()).toBe(true);
    expect(await getChangeOrder(t.app, actor, id)).toMatchObject(order);
  });

  it("refuses a save from a page that missed someone else's", async () => {
    const { actor, job } = await company();
    const { id } = must(await logExtra(t.app, actor, (await job("One")).id, randomUUID(), lights));
    const order = { title: "Relocate fixtures", scope: "Move 12.", labor: "", material: "", schedule: "", cents: 1_245_000 };
    const first = { version: 1, status: "not_sent", savedAt: null };
    must(await saveChangeOrder(t.app, actor, id, first, order));
    // The same save again, after a lost answer, is not a conflict.
    must(await saveChangeOrder(t.app, actor, id, first, order));
    const seen = { ...first, savedAt: (await getChangeOrder(t.app, actor, id))!.updatedAt.getTime() };
    must(await saveChangeOrder(t.app, actor, id, seen, { ...order, cents: 1_590_000, schedule: "Two days" }));
    expect(await saveChangeOrder(t.app, actor, id, seen, { ...order, title: "Other" })).toEqual({ ok: false, reason: "changed" });
    expect(await getChangeOrder(t.app, actor, id)).toMatchObject({ cents: 1_590_000, schedule: "Two days" });
    expect(describeLine((await getExtra(t.app, actor, id))!.history.at(-1)!)).toBe("Saved the change order at $15,900");
  });
});
