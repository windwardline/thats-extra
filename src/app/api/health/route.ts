import { checkAiHealth } from "@/lib/ai-health";

export const dynamic = "force-dynamic";

export async function GET() {
  const r = await checkAiHealth();
  // Shared for a minute, so a public URL cannot be used to spend Groq's limit.
  return Response.json(r.json, {
    status: r.status,
    headers: { "Cache-Control": "public, max-age=0, s-maxage=60" },
  });
}
