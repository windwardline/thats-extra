import { describe, expect, it } from "vitest";
import { FIELD_LIMITS, fieldReportSchema } from "@/lib/schema";
import { MIDTOWN_SCENARIO } from "@/lib/sample-scenario";

describe("fieldReportSchema", () => {
  it("accepts the Midtown sample scenario", () => {
    expect(fieldReportSchema.safeParse(MIDTOWN_SCENARIO).success).toBe(true);
  });

  it("rejects a bad email and short description", () => {
    const bad = { ...MIDTOWN_SCENARIO, pmEmail: "not-an-email", description: "short" };
    const result = fieldReportSchema.safeParse(bad);
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path[0]);
      expect(paths).toContain("pmEmail");
      expect(paths).toContain("description");
    }
  });

  it("rejects an unknown trade", () => {
    expect(fieldReportSchema.safeParse({ ...MIDTOWN_SCENARIO, trade: "Plumbing" }).success).toBe(false);
  });

  it.each(Object.entries(FIELD_LIMITS))("caps %s at %i characters", (field, max) => {
    const fill = (n: number) => (field === "pmEmail" ? `${"a".repeat(n - 12)}@example.com` : "x".repeat(n));
    const over = fieldReportSchema.safeParse({ ...MIDTOWN_SCENARIO, [field]: fill(max + 1) });
    expect(over.error?.issues.some((i) => i.path[0] === field && i.code === "too_big")).toBe(true);
  });

  it("caps every free-text field", () => {
    const enums = ["trade", "changeType", "urgency"];
    const text = Object.keys(fieldReportSchema.shape).filter((k) => !enums.includes(k));
    expect(Object.keys(FIELD_LIMITS).sort()).toEqual(text.sort());
  });
});
