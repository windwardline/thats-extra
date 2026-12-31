import { createHash } from "node:crypto";
import type { Db } from "@/lib/db/types";

export type Limit = { bucket: string; max: number; windowSeconds: number };

const KEEP_MS = 2 * 24 * 60 * 60 * 1_000;

/**
 * Counts one use of a limit and says whether it is allowed. Counts live in the
 * database, so every server instance shares them. Keys are hashed to keep
 * addresses out of plain view, not to hide them: someone holding this table
 * could find an IP address by trying them all. Rows go after two days.
 */
export function takeLimit(db: Db, limit: Limit, key: string, now: Date): Promise<boolean> {
  const size = limit.windowSeconds * 1_000;
  const windowStart = new Date(Math.floor(now.getTime() / size) * size);
  const hash = createHash("sha256").update(key).digest("hex");
  return db.transaction(async (tx) => {
    await tx.query("delete from rate_counters where window_start < $1", [new Date(now.getTime() - KEEP_MS)]);
    const [row] = await tx.query<{ hits: number }>(
      `insert into rate_counters (bucket, key_hash, window_start, hits) values ($1, $2, $3, 1)
       on conflict (bucket, key_hash, window_start) do update set hits = rate_counters.hits + 1
       returning hits`,
      [limit.bucket, hash, windowStart],
    );
    return row.hits <= limit.max;
  });
}
