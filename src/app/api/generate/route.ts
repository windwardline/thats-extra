import { handleGenerate } from "@/lib/generate-handler";
import { createLiveLimiter } from "@/lib/live-limit";

// Headroom for one 15s Groq attempt plus the fallback path.
export const maxDuration = 30;

/** Well above a report with every field at its limit. */
const MAX_BODY_CHARS = 32_000;

// The Groq key allows 100 requests a day across every app that shares it.
const allowLive = createLiveLimiter({
  perClient: 5,
  windowMs: 10 * 60 * 1_000,
  perClientDay: 10,
  perDay: 40,
});

/** Null, which fails validation, for a body that is oversized or not JSON. */
async function readBody(req: Request): Promise<unknown> {
  try {
    const text = await req.text();
    return text.length > MAX_BODY_CHARS ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  // Vercel sets x-real-ip itself, so a visitor cannot choose it.
  const client = req.headers.get("x-real-ip") ?? "unknown";
  const r = await handleGenerate(await readBody(req), {
    allowLive: () => allowLive(client, Date.now()),
  });
  return Response.json(r.json, { status: r.status });
}
