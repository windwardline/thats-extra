import type { AiHealth } from "@/lib/ai-health";
import type { DatabaseHealth } from "@/lib/db/health";

/**
 * Shares one answer among callers for `ms`, failures included, so an outage or
 * a flood of requests does not become a flood of checks. An older answer is
 * never given: the next caller waits for a new one.
 */
export function keepFor<T>(ms: number, check: () => Promise<T>, now: () => number = Date.now): () => Promise<T> {
  let last: { at: number; answer: Promise<T> } | undefined;
  return () => {
    if (!last || now() - last.at >= ms) last = { at: now(), answer: check() };
    return last.answer;
  };
}

/** One answer for the model and the database. Either one failing is a 503. */
export function combineHealth(ai: AiHealth, database: DatabaseHealth) {
  const ok = ai.status === 200 && database === "ok";
  return {
    status: ok ? 200 : 503,
    json: { ...ai.json, status: ok ? "ok" : "degraded", database },
  };
}
