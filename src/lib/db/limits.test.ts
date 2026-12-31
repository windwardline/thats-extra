import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { takeLimit } from "@/lib/db/limits";
import { createTestDb, type TestDb } from "@/lib/db/testing";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);
afterAll(() => t?.close());

const limit = { bucket: "test", max: 3, windowSeconds: 900 };
const at = (iso: string) => new Date(iso);
const rows = () => t.admin.transaction((tx) => tx.query("select * from rate_counters"));

describe("takeLimit", () => {
  it("allows the limit, refuses the next, and allows again in the next window", async () => {
    const now = at("2027-01-05T12:00:00Z");
    const taken = [];
    for (let i = 0; i < 4; i++) taken.push(await takeLimit(t.app, limit, "sam@example.com", now));
    expect(taken).toEqual([true, true, true, false]);
    expect(await takeLimit(t.app, limit, "sam@example.com", at("2027-01-05T12:15:00Z"))).toBe(true);
  });

  it("counts each key and each bucket apart", async () => {
    const now = at("2027-01-05T12:00:00Z");
    expect(await takeLimit(t.app, limit, "other@example.com", now)).toBe(true);
    expect(await takeLimit(t.app, { ...limit, bucket: "other" }, "sam@example.com", now)).toBe(true);
  });

  it("stores a hash, never the key", async () => {
    expect(JSON.stringify(await rows())).not.toContain("example.com");
  });

  it("removes counters older than two days", async () => {
    await takeLimit(t.app, limit, "late@example.com", at("2027-01-09T12:00:00Z"));
    expect(await rows()).toHaveLength(1);
  });
});
