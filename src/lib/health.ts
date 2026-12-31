import type { AiHealth } from "@/lib/ai-health";
import type { DatabaseHealth } from "@/lib/db/health";

/** One answer for the model and the database. Either one failing is a 503. */
export function combineHealth(ai: AiHealth, database: DatabaseHealth) {
  const ok = ai.status === 200 && database === "ok";
  return {
    status: ok ? 200 : 503,
    json: { ...ai.json, status: ok ? "ok" : "degraded", database },
  };
}
