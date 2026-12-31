import { describe, expect, it } from "vitest";
import { nameRequester } from "@/lib/requester";
import { MIDTOWN_SCENARIO } from "@/lib/sample-scenario";

const LINE = "Requested by: Tom Brandt, GC superintendent, on December 1, 2026";
const OPENING =
  "Windward Electric Co. submits this change request for the Midtown Office Renovation project, covering twelve relocated fixtures.";

describe("nameRequester", () => {
  it("adds who asked after the opening paragraph when the draft leaves it out", () => {
    const draft = `Subject: Change Request\n\nTo the Project Team,\n\n${OPENING}\n\nLabor: six hours.`;
    expect(nameRequester(draft, MIDTOWN_SCENARIO)).toBe(
      `Subject: Change Request\n\nTo the Project Team,\n\n${OPENING}\n\n${LINE}\n\nLabor: six hours.`,
    );
  });

  it("never lands in the email's header, however long the project name", () => {
    const head = `To: pm@example.com\nSubject: Change Request — ${"Harborview Clinic ".repeat(6)}(Design Revision)`;
    expect(nameRequester(`${head}\n\nHi,\n\n${OPENING}\n\nThanks,`, MIDTOWN_SCENARIO)).toBe(
      `${head}\n\nHi,\n\n${OPENING}\n\n${LINE}\n\nThanks,`,
    );
  });

  it("does not mistake a short name for part of another word", () => {
    const report = { ...MIDTOWN_SCENARIO, requestedBy: "Al, GC superintendent", requestedOn: "" };
    expect(nameRequester(`${OPENING} It also shifts the whips.`, report)).toContain("Requested by: Al, GC");
    const named = `${OPENING} Al's direction was verbal.`;
    expect(nameRequester(named, report)).toBe(named);
  });

  it("stays above the signature in a short email", () => {
    expect(nameRequester("Hi,\n\nTwelve fixtures moved.\n\nThanks,\nDave", MIDTOWN_SCENARIO)).toBe(
      `Hi,\n\nTwelve fixtures moved.\n\n${LINE}\n\nThanks,\nDave`,
    );
  });

  it("separates the line when the draft uses single line breaks", () => {
    expect(nameRequester(`Hi,\n${OPENING}\nLabor: six hours.`, MIDTOWN_SCENARIO)).toBe(
      `Hi,\n${OPENING}\n\n${LINE}\n\nLabor: six hours.`,
    );
  });

  it("adds it at the end of a draft with no full paragraph", () => {
    expect(nameRequester("Short note.", MIDTOWN_SCENARIO)).toBe(`Short note.\n\n${LINE}`);
  });

  it("leaves a draft alone when it already names them, whatever spaces it uses", () => {
    for (const name of ["Tom Brandt", "Tom\u00a0Brandt", "Tom\u202fBrandt", "TOM BRANDT"]) {
      const draft = `${OPENING} ${name} directed the work on December 1, 2026.`;
      expect(nameRequester(draft, MIDTOWN_SCENARIO)).toBe(draft);
    }
  });

  it("adds the line when the draft names them but drops the date", () => {
    const draft = `${OPENING} Tom Brandt directed the work on December 12, 2026.`;
    expect(nameRequester(draft, MIDTOWN_SCENARIO)).toBe(`${draft}\n\n${LINE}`);
    expect(nameRequester(draft, { ...MIDTOWN_SCENARIO, requestedOn: "" })).toBe(draft);
  });

  it("recognizes the date however the draft writes it", () => {
    for (const date of ["December 1st", "Dec. 1, 2026", "1 December 2026", "12/1/2026", "12/01/26", "2026-12-01"]) {
      const draft = `${OPENING} Tom Brandt directed the work on ${date}.`;
      expect(nameRequester(draft, MIDTOWN_SCENARIO), date).toBe(draft);
    }
  });
});
