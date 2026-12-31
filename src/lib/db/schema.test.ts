import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "@/lib/db/testing";
import type { Tx } from "@/lib/db/types";

// Table names come from the database, so a table added later is covered.

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const GC_B = "00000000-0000-4000-8000-0000000000b1";
const JOB_A = "00000000-0000-4000-8000-0000000000a2";

let t: TestDb;
let tables: { name: string; owned: boolean; read: string; remove: string }[];

const code = (p: Promise<unknown>) => p.then(() => "allowed", (e: { code?: string }) => e.code);
const scope = (tx: Tx, name: string, company = "") =>
  tx.query("select set_config('app.scope', $1, true), set_config('app.company_id', $2, true)", [name, company]);

beforeAll(async () => {
  t = await createTestDb();
  await t.admin.transaction(async (tx) => {
    for (const [id, gc, job] of [
      [A, "00000000-0000-4000-8000-0000000000a1", JOB_A],
      [B, GC_B, "00000000-0000-4000-8000-0000000000b2"],
    ]) {
      await tx.query("insert into companies (id, name) values ($1, 'Company')", [id]);
      await tx.query("insert into office_users (company_id, email) values ($1, $2)", [id, `${job}@example.com`]);
      await tx.query("insert into gcs (id, company_id, name) values ($1, $2, 'GC')", [gc, id]);
      await tx.query(
        "insert into jobs (id, company_id, gc_id, name, trade, time_zone) values ($1, $2, $3, 'Job', 'hvac', 'UTC')",
        [job, id, gc],
      );
      await tx.query(
        "insert into events (company_id, job_id, kind, actor_kind, actor_label) values ($1, $2, 'job_added', 'office', 'x')",
        [id, job],
      );
    }
    tables = await tx.query(
      `select t.table_name as name, c.column_name is not null as owned,
              format('select %s from %I', coalesce(c.column_name, '1'), t.table_name) as read,
              format('delete from %I', t.table_name) as remove
         from information_schema.tables t
         left join information_schema.columns c
           on c.table_schema = t.table_schema and c.table_name = t.table_name and c.column_name = 'company_id'
        where t.table_schema = 'public' order by 1`,
    );
  });
}, 60_000);

afterAll(() => t?.close());

describe("database rules", () => {
  it("finds the tables", () => {
    expect(tables.map((t) => t.name)).toEqual(expect.arrayContaining(["companies", "events", "jobs", "rate_counters"]));
  });

  it("every public table has row-level security on", async () => {
    const off = await t.admin.transaction((tx) =>
      tx.query<{ relname: string }>(
        "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity",
      ),
    );
    expect(off).toEqual([]);
  });

  it("anon, authenticated and service_role hold no privilege on any public table", async () => {
    const held = await t.admin.transaction((tx) =>
      tx.query(
        `select r.role, c.relname, p.priv
           from unnest(array['anon', 'authenticated', 'service_role']) r(role)
           cross join pg_class c
           cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p(priv)
          where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
            and has_table_privilege(r.role, c.oid, p.priv)`,
      ),
    );
    expect(held).toEqual([]);
  });

  it("every company table returns nothing when no scope is set", async () => {
    const records = tables.filter((r) => r.owned || r.name === "companies");
    expect(records.length).toBeGreaterThanOrEqual(5);
    for (const { name, read } of records) {
      const rows = await t.app.transaction((tx) => tx.query(read));
      expect(rows, name).toEqual([]);
    }
  });

  it("each company sees only its own rows", async () => {
    for (const { name, read } of tables.filter((r) => r.owned)) {
      const rows = await t.app.transaction(async (tx) => {
        await scope(tx, "company", A);
        return tx.query<{ company_id: string }>(read);
      });
      expect(rows, name).toEqual([{ company_id: A }]);
    }
  });

  it("the app cannot delete from any table except rate_counters", async () => {
    for (const { name, remove } of tables) {
      const result = await code(t.app.transaction((tx) => tx.query(remove)));
      expect(result, name).toBe(name === "rate_counters" ? "allowed" : "42501");
    }
  });

  it("the app cannot change an event", async () => {
    const change = t.app.transaction(async (tx) => {
      await scope(tx, "company", A);
      await tx.query("update events set kind = 'other'");
    });
    expect(await code(change)).toBe("42501");
  });

  it("a job cannot point at another company's GC", async () => {
    const insert = t.app.transaction(async (tx) => {
      await scope(tx, "company", A);
      await tx.query(
        "insert into jobs (company_id, gc_id, name, trade, time_zone) values ($1, $2, 'Job', 'hvac', 'UTC')",
        [A, GC_B],
      );
    });
    expect(await code(insert)).toBe("23503");
  });

  it("the owner and sign-in scopes read no jobs, GCs or events", async () => {
    for (const who of ["owner", "signin"]) {
      for (const { name, read } of tables.filter((r) => ["jobs", "gcs", "events"].includes(r.name))) {
        const rows = await t.app.transaction(async (tx) => {
          await scope(tx, who);
          return tx.query(read);
        });
        expect(rows, `${who} ${name}`).toEqual([]);
      }
    }
  });

  it("CI runs against a real Postgres 17", async () => {
    if (!process.env.CI) return;
    expect(process.env.TEST_DATABASE_URL).toBeTruthy();
    const [row] = await t.admin.transaction((tx) => tx.query<{ server_version: string }>("show server_version"));
    expect(row.server_version).toMatch(/^17/);
  });
});
