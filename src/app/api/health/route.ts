import { unstable_cache } from "next/cache";
import { checkAiHealth } from "@/lib/ai-health";
import { getDb } from "@/lib/db/client";
import { checkDatabase } from "@/lib/db/health";
import { combineHealth } from "@/lib/health";

export const dynamic = "force-dynamic";

// One lookup a minute for every caller. The key is fixed and failures are kept
// too, so neither a query string nor an outage turns requests into Groq calls
// or database connections.
const cachedHealth = unstable_cache(
  async () => {
    const [ai, database] = await Promise.all([checkAiHealth(), checkDatabase(getDb)]);
    return combineHealth(ai, database);
  },
  ["health"],
  { revalidate: 60 },
);

export async function GET() {
  const r = await cachedHealth();
  return Response.json(r.json, { status: r.status, headers: { "Cache-Control": "no-store" } });
}
