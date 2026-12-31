import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { DatabaseNotConfigured, getDb } from "@/lib/db/client";
import { asCompany, asOwner, asSignIn } from "@/lib/db/scope";
import { createTestDb, type TestDb } from "@/lib/db/testing";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  await t.admin.transaction(async (tx) => {
    for (const id of [A, B]) {
      await tx.query("insert into companies (id, name) values ($1, 'Company')", [id]);
      await tx.query("insert into gcs (company_id, name) values ($1, 'GC')", [id]);
    }
  });
}, 60_000);
afterAll(() => t?.close());

const owners = "select company_id from gcs";

describe("scopes", () => {
  it("asCompany sees its own rows and none of another company's", async () => {
    expect(await asCompany(t.app, A, (tx) => tx.query(owners))).toEqual([{ company_id: A }]);
  });

  it("asCompany cannot write for another company", async () => {
    const write = asCompany(t.app, A, (tx) =>
      tx.query("insert into gcs (company_id, name) values ($1, 'Other')", [B]),
    );
    await expect(write).rejects.toMatchObject({ code: "42501" });
  });

  it("ends with the transaction", async () => {
    await asCompany(t.app, A, (tx) => tx.query(owners));
    expect(await t.app.transaction((tx) => tx.query(owners))).toEqual([]);
  });

  it("refuses a company id that is not a uuid before any query runs", async () => {
    const transaction = vi.fn();
    await expect(asCompany({ transaction }, "' or true --", async () => 1)).rejects.toThrow("company id");
    expect(transaction).not.toHaveBeenCalled();
  });

  it("rolls back when the function throws", async () => {
    const failed = asCompany(t.app, A, async (tx) => {
      await tx.query("insert into gcs (company_id, name) values ($1, 'Half done')", [A]);
      throw new Error("stop");
    });
    await expect(failed).rejects.toThrow("stop");
    expect(await asCompany(t.app, A, (tx) => tx.query(owners))).toHaveLength(1);
  });

  it("the owner and sign-in scopes see companies but no GCs", async () => {
    for (const as of [asOwner, asSignIn]) {
      expect(await as(t.app, (tx) => tx.query("select id from companies"))).toHaveLength(2);
      expect(await as(t.app, (tx) => tx.query(owners))).toEqual([]);
    }
  });
});

describe("getDb", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("refuses a remote database it cannot verify", () => {
    vi.stubEnv("DATABASE_URL", "postgres://u:p@db.example.com:6543/postgres?sslmode=no-verify");
    vi.stubEnv("DATABASE_CA_CERT", "");
    expect(() => getDb()).toThrow("DATABASE_CA_CERT");
  });

  it("says so when no database is configured", () => {
    vi.stubEnv("DATABASE_URL", "");
    expect(() => getDb()).toThrow(DatabaseNotConfigured);
  });
});
