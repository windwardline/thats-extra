import { logFailure } from "@/lib/auth/log";
import { DatabaseNotConfigured } from "@/lib/db/client";
import type { Db } from "@/lib/db/types";

export type DatabaseHealth = "ok" | "not_configured" | "unreachable";

/** Whether the database answers a query within 5 seconds. */
export async function checkDatabase(getDb: () => Db): Promise<DatabaseHealth> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const answer = getDb().transaction((tx) => tx.query("select 1"));
    const tooLong = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Object.assign(new Error("no answer"), { code: "timeout" })), 5_000);
    });
    await Promise.race([answer, tooLong]);
    return "ok";
  } catch (err) {
    if (err instanceof DatabaseNotConfigured) return "not_configured";
    logFailure("health: database unreachable", err);
    return "unreachable";
  } finally {
    clearTimeout(timer);
  }
}
