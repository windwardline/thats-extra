import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import { officeMayDraft, visitorMayDraft } from "@/lib/draft-limits";

const now = new Date("2026-12-31T12:00:00Z");
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
}, 60_000);
afterAll(() => t?.close());

const allowed = async (tries: number, one: (i: number) => Promise<boolean>) => {
  let count = 0;
  for (let i = 0; i < tries; i++) count += (await one(i)) ? 1 : 0;
  return count;
};

it("a busy demo cannot use up the offices' drafts", async () => {
  expect(await allowed(8, () => visitorMayDraft(t.app, "203.0.113.1", now))).toBe(5);
  expect(await allowed(40, (i) => visitorMayDraft(t.app, `198.51.100.${i}`, now))).toBe(20);
  expect(await allowed(12, () => officeMayDraft(t.app, "one company", now))).toBe(10);
});
