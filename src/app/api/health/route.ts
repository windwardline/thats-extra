import { checkAiHealth } from "@/lib/ai-health";
import { getDb } from "@/lib/db/client";
import { checkDatabase } from "@/lib/db/health";
import { combineHealth, keepFor } from "@/lib/health";

export const dynamic = "force-dynamic";

// One check a minute on each running instance. Next's own cache would hand the
// first caller of the day yesterday's answer, and that caller is the monitor.
const health = keepFor(60_000, async () => {
  const [ai, database] = await Promise.all([checkAiHealth(), checkDatabase(getDb)]);
  return combineHealth(ai, database);
});

export async function GET() {
  const r = await health();
  return Response.json(r.json, { status: r.status, headers: { "Cache-Control": "no-store" } });
}
