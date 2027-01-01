import { describe, expect, it } from "vitest";
import { nextStep, noticeDue, standing, type Work } from "@/lib/extras/next-step";

const work = (over: Partial<Work> = {}): Work => ({
  askedBy: "Tom Brandt",
  status: "confirmed",
  // 11 PM on the 3rd in New York, already the 4th in London.
  createdAt: new Date("2027-01-04T04:00:00Z"),
  linkMadeAt: new Date("2027-01-04T04:00:00Z"),
  linkExpiresAt: new Date("2027-02-03T04:00:00Z"),
  openedAt: null,
  answeredName: "Tom Brandt",
  timeZone: "America/New_York",
  noticeDays: null,
  noticeSentOn: null,
  priced: null,
  billing: null,
  submitted: null,
  approved: null,
  paid: null,
  ...over,
});
const on = (day: string) => new Date(`${day}T17:00:00Z`);

describe("when notice is due", () => {
  it("counts days from the day it was logged, in the job's own time zone", () => {
    expect(noticeDue(work({ noticeDays: 7 }))).toBe("2027-01-10");
    expect(noticeDue(work({ noticeDays: 30 }))).toBe("2027-02-02");
  });

  it("is due until it is marked sent, the GC approves the extra, or it is voided", () => {
    expect(noticeDue(work())).toBeNull();
    expect(noticeDue(work({ noticeDays: 7, noticeSentOn: "2027-01-05" }))).toBeNull();
    for (const billing of ["submitted", "rejected"] as const) expect(noticeDue(work({ noticeDays: 7, billing }))).toBe("2027-01-10");
    for (const billing of ["approved", "paid"] as const) expect(noticeDue(work({ noticeDays: 7, billing }))).toBeNull();
    expect(noticeDue(work({ noticeDays: 7, status: "void" }))).toBeNull();
  });
});

describe("what an extra needs next", () => {
  const says = (over: Partial<Work>, day = "2027-01-04") => nextStep(work(over), on(day))?.words ?? null;

  it("brings up a notice date once it is close, beside what else is needed", () => {
    const over = { noticeDays: 7, status: "disputed" as const };
    const notice = (day: string) => nextStep(work(over), on(day))?.notice;
    expect(notice("2027-01-04")).toBeUndefined();
    expect(says(over, "2027-01-07")).toBe("Correct the request");
    expect(notice("2027-01-07")).toBe("Notice due Jan 10");
    expect(notice("2027-01-10")).toBe("Notice due today");
    expect(notice("2027-01-11")).toBe("Notice was due Jan 10");
  });

  it.each<[string, Partial<Work>]>([
    ["Needs a price", {}],
    ["Ready to submit", { priced: 50_000 }],
    ["Rejected by the GC", { priced: 50_000, billing: "rejected" }],
    ["Make the link", { status: "not_sent", linkMadeAt: null, linkExpiresAt: null }],
  ])("%s", (words, over) => expect(says(over)).toBe(words));

  it("waits a day before it brings up a link nobody opened, and says when one ran out", () => {
    expect(says({ status: "waiting" }, "2027-01-04")).toBeNull();
    expect(says({ status: "waiting" }, "2027-01-06")).toBe("Remind Tom to open it");
    expect(says({ status: "waiting", openedAt: on("2027-01-04") }, "2027-01-05")).toBeNull();
    expect(says({ status: "waiting", openedAt: on("2027-01-04") }, "2027-01-07")).toBe("Ask Tom for an answer");
    expect(says({ status: "waiting" }, "2027-02-04")).toBe("Make a new link");
  });

  it("says what is still to collect after an approval or a part payment", () => {
    expect(says({ billing: "approved", submitted: 600_000, approved: 500_000 })).toBe("$5,000 still to collect");
    expect(says({ billing: "paid", submitted: 600_000, approved: 500_000, paid: 50_000 })).toBe("$4,500 still to collect");
    expect(says({ billing: "paid", submitted: 600_000, paid: 600_000 })).toBeNull();
  });

  it("is quiet about work that is billed or void", () => {
    expect(says({ billing: "submitted", submitted: 5 })).toBeNull();
    expect(says({ status: "void", noticeDays: 1 }, "2027-03-01")).toBeNull();
  });
});

describe("where an answer stands", () => {
  it("never says a link was sent, because we only know it was made and opened", () => {
    const now = on("2027-01-05");
    expect(standing(work({ status: "waiting" }), now)).toBe("Link made, not opened yet");
    expect(standing(work({ status: "waiting", openedAt: now }), now)).toBe("Tom opened it, no answer yet");
    expect(standing(work({ status: "waiting" }), on("2027-02-04"))).toBe("Tom’s link ran out");
    expect(standing(work(), now)).toBe("Confirmed by Tom Brandt");
  });
});
