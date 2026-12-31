import { describe, expect, it } from "vitest";
import { createLiveLimiter } from "@/lib/live-limit";

const LIMITS = { perClient: 2, windowMs: 1_000, perClientDay: 3, perDay: 4 };

describe("createLiveLimiter", () => {
  it("refuses a client over its window and allows it again afterwards", () => {
    const allow = createLiveLimiter(LIMITS);
    expect([allow("a", 0), allow("a", 1), allow("a", 2)]).toEqual([true, true, false]);
    expect(allow("a", 1_001)).toBe(true);
  });

  it("counts clients separately", () => {
    const allow = createLiveLimiter(LIMITS);
    allow("a", 0);
    allow("a", 0);
    expect(allow("b", 0)).toBe(true);
  });

  it("caps one client for a day, leaving room for others", () => {
    const allow = createLiveLimiter(LIMITS);
    expect([0, 2_000, 4_000, 6_000].map((t) => allow("a", t))).toEqual([true, true, true, false]);
    expect(allow("b", 6_000)).toBe(true);
  });

  it("caps all clients together for a day", () => {
    const allow = createLiveLimiter(LIMITS);
    expect(["a", "b", "c", "d", "e"].map((c) => allow(c, 0))).toEqual([true, true, true, true, false]);
    expect(allow("e", 24 * 60 * 60 * 1_000)).toBe(true);
  });

  it("does not spend the daily cap on refused requests", () => {
    const allow = createLiveLimiter(LIMITS);
    for (let i = 0; i < 10; i++) allow("a", 0);
    expect(allow("b", 0)).toBe(true);
  });
});
