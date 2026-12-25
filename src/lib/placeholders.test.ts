import { describe, expect, it } from "vitest";
import { dropPlaceholders } from "@/lib/placeholders";

describe("dropPlaceholders", () => {
  it("removes a sign-off line the report gave no value for", () => {
    const email = "Hi,\n\nPlease approve.\n\nRenee Alvarez\nPhone: [Insert Phone]\n[Date]";
    expect(dropPlaceholders({ emailDraft: email }, "")).toEqual({
      emailDraft: "Hi,\n\nPlease approve.\n\nRenee Alvarez",
    });
  });

  it("refuses a placeholder inside a sentence, where removal would change the meaning", () => {
    const text = "Work must be approved in writing by [Insert Date] so that the ceiling can close on schedule.";
    expect(() => dropPlaceholders({ scheduleImpact: text }, "")).toThrow(/placeholder/i);
  });

  it("refuses a section that held nothing else", () => {
    expect(() => dropPlaceholders({ title: "[Title]" }, "")).toThrow(/placeholder/i);
  });

  it("keeps brackets the report itself used, and text without any", () => {
    const pkg = { title: "Relocate [Area B] fixtures", laborImpact: "Two electricians.\n\nSix hours." };
    expect(dropPlaceholders(pkg, "Fixtures in [Area B] move.")).toEqual(pkg);
  });
});
