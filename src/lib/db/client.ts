import { Pool, type PoolConfig } from "pg";
import type { Db, Tx } from "@/lib/db/types";

/** No DATABASE_URL: a preview, a local build, or production before setup. */
export class DatabaseNotConfigured extends Error {
  constructor() {
    super("DATABASE_URL is not set");
    this.name = "DatabaseNotConfigured";
  }
}

let current: { url: string; db: Db } | undefined;

/** One small pool per server instance, opened on first use. */
export function getDb(): Db {
  const url = process.env.DATABASE_URL;
  if (!url) throw new DatabaseNotConfigured();
  if (current?.url !== url) current = { url, db: poolDb(new Pool(poolConfig(url))) };
  return current.db;
}

function poolConfig(connection: string): PoolConfig {
  const url = new URL(connection);
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  const ca = process.env.DATABASE_CA_CERT;
  if (!local && !ca) throw new Error("DATABASE_CA_CERT is not set, so the database server cannot be verified");
  // pg lets sslmode in the address override the ssl option, certificate and all.
  url.searchParams.delete("sslmode");
  return {
    connectionString: url.href,
    ssl: local ? false : { ca, rejectUnauthorized: true },
    max: 3,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 5_000,
    query_timeout: 8_000,
  };
}

/**
 * Queries never name a prepared statement: Supabase's shared pooler gives each
 * transaction whichever connection is free.
 */
export function poolDb(pool: Pool): Db {
  // An idle connection can drop. Without a listener, Node ends the process.
  pool.on("error", (err) => console.error("db: idle connection lost:", (err as { code?: string }).code ?? err.name));
  return {
    async transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      let broken = false;
      try {
        await client.query("begin");
        const value = await fn({
          query: async <R>(sql: string, params?: unknown[]) => (await client.query(sql, params)).rows as R[],
        });
        // Postgres answers commit with ROLLBACK when a query failed and the
        // error was swallowed. Nothing was saved, so don't report that it was.
        const end = await client.query("commit");
        if (end.command === "ROLLBACK") throw new Error("transaction was rolled back");
        return value;
      } catch (err) {
        await client.query("rollback").catch(() => {
          broken = true;
        });
        throw err;
      } finally {
        client.release(broken);
      }
    },
  };
}
