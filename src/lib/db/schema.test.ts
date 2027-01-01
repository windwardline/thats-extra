import { createHash } from "node:crypto";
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
      const [{ id: extra }] = await tx.query<{ id: string }>(
        `insert into extras (company_id, job_id, number, request, asked_by, logged_by)
         values ($1, $2, 1, 'x', 'x', 'x') returning id`,
        [id, job],
      );
      const hash = createHash("sha256").update(id).digest("hex");
      await tx.query("insert into crew_links (company_id, job_id, token_hash) values ($1, $2, $3)", [id, job, hash]);
      await tx.query(
        "insert into confirmations (company_id, extra_id, version, token_hash, shown, expires_at) values ($1, $2, 1, $3, '{}', now())",
        [id, extra, hash],
      );
      await tx.query(
        "insert into billing_entries (company_id, extra_id, kind, amount_cents, dated) values ($1, $2, 'paid', 1, now())",
        [id, extra],
      );
      await tx.query(
        "insert into change_orders (extra_id, company_id, version, status, title, scope) values ($1, $2, 1, 'waiting', 'x', 'x')",
        [extra, id],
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

  it("anon, authenticated and service_role hold no privilege on any sequence", async () => {
    const held = await t.admin.transaction((tx) =>
      tx.query(
        `select r.role, c.relname
           from unnest(array['anon', 'authenticated', 'service_role']) r(role)
           cross join pg_class c
          where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
            and has_sequence_privilege(r.role, c.oid, 'USAGE, SELECT, UPDATE')`,
      ),
    );
    expect(held).toEqual([]);
  });

  it("the server's role gives up on a stuck query or an abandoned transaction", async () => {
    const [role] = await t.admin.transaction((tx) =>
      tx.query<{ rolconfig: string[] }>("select rolconfig from pg_roles where rolname = 'app_server'"),
    );
    expect(role.rolconfig).toEqual(["statement_timeout=8s", "idle_in_transaction_session_timeout=15s"]);
  });

  it("history is timed when each line is written, not when its transaction began", async () => {
    const add = "insert into events (company_id, kind, actor_kind, actor_label) values ($1, 'x', 'office', 'x') returning at::text";
    const times = await t.admin.transaction(async (tx) => {
      const rows = [await tx.query<{ at: string }>(add, [A])];
      await tx.query("select pg_sleep(0.01)");
      rows.push(await tx.query<{ at: string }>(add, [A]));
      await tx.query("delete from events where kind = 'x'");
      return rows.map(([row]) => row.at);
    });
    expect(times[0]).not.toBe(times[1]);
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

  // None of these name the company in a WHERE: only the policy stands between
  // a forgetful query and another company's rows.
  const X = "00000000-0000-4000-8000-0000000000ff";
  const HASH = "f".repeat(64);
  const INSERTS: Record<string, string> = {
    billing_entries: `insert into billing_entries (company_id, extra_id, kind, amount_cents, dated) values ($1, '${X}', 'paid', 1, now())`,
    change_orders: `insert into change_orders (company_id, extra_id, version, status, title, scope) values ($1, '${X}', 1, 'x', 'x', 'x')`,
    confirmations: `insert into confirmations (company_id, extra_id, version, token_hash, shown, expires_at) values ($1, '${X}', 1, '${HASH}', '{}', now())`,
    crew_links: `insert into crew_links (company_id, job_id, token_hash) values ($1, '${X}', '${HASH}')`,
    extras: `insert into extras (company_id, job_id, number, request, asked_by, logged_by) values ($1, '${X}', 9, 'x', 'x', 'x')`,
    office_users: "insert into office_users (company_id, email) values ($1, 'new@example.com')",
    gcs: "insert into gcs (company_id, name) values ($1, 'New')",
    jobs: `insert into jobs (company_id, gc_id, name, trade, time_zone) values ($1, '${GC_B}', 'New', 'hvac', 'UTC')`,
    events: "insert into events (company_id, kind, actor_kind, actor_label) values ($1, 'x', 'office', 'x')",
  };
  const everything = () =>
    t.admin.transaction(async (tx) => ({
      companies: await tx.query("select * from companies order by id"),
      users: await tx.query("select * from office_users order by id"),
      jobs: await tx.query("select * from jobs order by id"),
      gcs: await tx.query("select * from gcs order by id"),
      events: await tx.query("select * from events order by id"),
    }));
  const as = (who: string, sql: string, params: unknown[] = []) =>
    code(
      t.app.transaction(async (tx) => {
        await scope(tx, who, who === "company" ? A : "");
        await tx.query(sql, params);
      }),
    );

  it("a company cannot add a row to another company, in any table", async () => {
    expect(Object.keys(INSERTS).sort()).toEqual(tables.filter((r) => r.owned).map((r) => r.name));
    const before = await everything();
    for (const [name, sql] of Object.entries(INSERTS)) expect(await as("company", sql, [B]), name).toBe("42501");
    expect(await everything()).toEqual(before);
  });

  it("a company cannot move its own rows to another company", async () => {
    expect(await as("company", "update office_users set company_id = $1", [B])).toBe("42501");
    expect(await as("company", "update jobs set company_id = $1, gc_id = $2", [B, GC_B])).toBe("42501");
  });

  it("a company's change to every row reaches only its own", async () => {
    const ofB = async () => {
      const { users, jobs, gcs } = await everything();
      return [...users, ...jobs, ...gcs].filter((row) => (row as { company_id: string }).company_id === B);
    };
    const before = await ofB();
    expect(before).toHaveLength(3);
    expect(await as("company", "update office_users set created_at = 'epoch'")).toBe("allowed");
    expect(await as("company", "update jobs set created_at = 'epoch'")).toBe("allowed");
    expect(await as("company", "update gcs set name = 'Taken by ' || id")).toBe("allowed");
    expect(await ofB()).toEqual(before);
  });

  it("only the owner can add, rename or pause a company", async () => {
    const before = await everything();
    for (const who of ["company", "signin", ""]) {
      expect(await as(who, "insert into companies (name) values ('New')"), who).toBe("42501");
      // No row is visible to change, so this finds nothing rather than failing.
      await as(who, "update companies set name = 'Taken', suspended_at = now()");
    }
    expect(await everything()).toEqual(before);
  });

  it("the sign-in scope can add and change nothing", async () => {
    const before = await everything();
    for (const [name, sql] of Object.entries(INSERTS)) expect(await as("signin", sql, [B]), name).toBe("42501");
    await as("signin", "update office_users set removed_at = now()");
    await as("signin", "update jobs set closed_at = now()");
    await as("signin", "update gcs set name = 'Taken'");
    expect(await everything()).toEqual(before);
  });

  it("nothing about a GC can be changed but its name", async () => {
    for (const column of ["id", "company_id", "created_at"]) {
      expect(await as("company", `update gcs set ${column} = ${column}`), column).toBe("42501");
    }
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
