import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Db, Tx } from "@/lib/db/types";

/**
 * A throwaway database with every migration applied. `app` has the server's
 * rights; `admin` owns the tables and is for setup and for checking.
 */
export type TestDb = { app: Db; admin: Db; close(): Promise<void> };

type Engine = { db: Db; exec(sql: string): Promise<unknown>; close(): Promise<void> };

// Supabase has these roles, and grants them every new table unless a migration
// says otherwise. Copying that here lets a test catch a missing revoke.
const SUPABASE_DEFAULTS = `
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    begin
      execute format('create role %I nologin', r);
    exception when duplicate_object or unique_violation then null;
    end;
  end loop;
end $$;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
`;

export async function createTestDb(): Promise<TestDb> {
  const url = process.env.TEST_DATABASE_URL;
  const engine = url ? await postgres(url) : await pglite();
  try {
    await engine.exec(SUPABASE_DEFAULTS);
    const dir = join(process.cwd(), "supabase/migrations");
    for (const file of readdirSync(dir).sort()) await engine.exec(readFileSync(join(dir, file), "utf8"));
  } catch (err) {
    await engine.close();
    throw err;
  }
  const app: Db = {
    transaction: (fn) =>
      engine.db.transaction(async (tx) => {
        await tx.query("set local role app_server");
        return fn(tx);
      }),
  };
  return { app, admin: engine.db, close: engine.close };
}

/** Postgres inside Node: no server to install, and it runs in a sandbox. */
async function pglite(): Promise<Engine> {
  const { PGlite } = await import("@electric-sql/pglite");
  const lite = await PGlite.create();
  return {
    db: {
      transaction: (fn) =>
        lite.transaction((tx) =>
          fn({ query: async <R>(sql: string, params?: unknown[]) => (await tx.query<R>(sql, params)).rows }),
        ),
    },
    exec: (sql) => lite.exec(sql),
    close: () => lite.close(),
  };
}

/** A new database on a real server, dropped on close. CI uses this. */
async function postgres(url: string): Promise<Engine> {
  const { Pool } = await import("pg");
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  const server = new Pool({ connectionString: url, max: 1 });
  await server.query(`create database ${name}`);
  const target = new URL(url);
  target.pathname = `/${name}`;
  const pool = new Pool({ connectionString: target.href, max: 4 });
  return {
    db: {
      async transaction<T>(fn: (tx: Tx) => Promise<T>) {
        const client = await pool.connect();
        try {
          await client.query("begin");
          const value = await fn({
            query: async <R>(sql: string, params?: unknown[]) => (await client.query(sql, params)).rows as R[],
          });
          await client.query("commit");
          return value;
        } catch (err) {
          await client.query("rollback");
          throw err;
        } finally {
          client.release();
        }
      },
    },
    exec: (sql) => pool.query(sql),
    async close() {
      await pool.end();
      await server.query(`drop database ${name} with (force)`);
      await server.end();
    },
  };
}
