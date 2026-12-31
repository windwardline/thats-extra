import { describe, expect, it } from "vitest";
import { generateSamplePackage } from "@/lib/generator";
import { changeRequestPackageSchema } from "@/lib/schema";
import { MIDTOWN_SCENARIO } from "@/lib/sample-scenario";

describe("generateSamplePackage", () => {
  const pkg = generateSamplePackage(MIDTOWN_SCENARIO);

  it("produces a package that satisfies the schema", () => {
    expect(changeRequestPackageSchema.safeParse(pkg).success).toBe(true);
  });

  it("is deterministic", () => {
    expect(generateSamplePackage(MIDTOWN_SCENARIO)).toEqual(pkg);
  });

  it("weaves the report facts into the output", () => {
    expect(pkg.title).toContain(MIDTOWN_SCENARIO.projectName);
    expect(pkg.executiveSummary).toContain(MIDTOWN_SCENARIO.companyName);
    expect(pkg.laborImpact).toContain("Two electricians");
    expect(pkg.emailDraft).toContain(MIDTOWN_SCENARIO.submittedBy.split(",")[0]);
  });

  it("puts who asked, and when, in the letter and the email", () => {
    for (const text of [pkg.customerFacingRequest, pkg.emailDraft]) {
      expect(text).toContain("Requested by: Tom Brandt, GC superintendent, on December 1, 2026");
    }
  });

  it("leaves out a date or address the report does not give", () => {
    const bare = generateSamplePackage({ ...MIDTOWN_SCENARIO, requestedOn: "", pmEmail: "" });
    expect(bare.customerFacingRequest).toMatch(/Requested by: Tom Brandt, GC superintendent$/m);
    expect(bare.emailDraft).toMatch(/^Subject: /);
  });

  it("keeps GC in capitals mid-sentence", () => {
    expect(Object.values(pkg).join("\n")).not.toMatch(/\bgc\b/);
  });

  it("adapts wording to HVAC trade", () => {
    const hvac = generateSamplePackage({ ...MIDTOWN_SCENARIO, trade: "HVAC" });
    expect(hvac.customerFacingRequest.toLowerCase()).toContain("mechanical");
  });

  it("asserts nothing the report did not say", () => {
    const text = Object.values(pkg).join("\n");
    expect(text).not.toMatch(
      /photo|attached|field measurement|contract rates|qualified|supplier documentation|installed per|drawings at your/i,
    );
  });
});
