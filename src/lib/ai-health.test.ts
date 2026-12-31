import { describe, expect, it, vi } from "vitest";
import { checkAiHealth } from "@/lib/ai-health";
import { DEFAULT_MODEL } from "@/lib/draft";

const answer = (status: number) => vi.fn().mockResolvedValue(new Response("{}", { status }));

describe("checkAiHealth", () => {
  it("is ok when Groq serves the configured model", async () => {
    const fetchFn = answer(200);
    const r = await checkAiHealth({ apiKey: "k", fetchFn });
    expect(r).toEqual({ status: 200, json: { status: "ok", model: DEFAULT_MODEL } });
    expect(fetchFn.mock.calls[0][0]).toBe(`https://api.groq.com/openai/v1/models/${DEFAULT_MODEL}`);
  });

  // llama-3.3-70b-versatile was shut down on 2026-08-16. Every call failed, the
  // handler fell back to the sample, and nothing reported it until 2026-12-25.
  it("fails when the model no longer exists", async () => {
    const r = await checkAiHealth({ apiKey: "k", model: "gone", fetchFn: answer(404) });
    expect(r).toEqual({ status: 503, json: { status: "degraded", model: "gone", reason: "model_unavailable" } });
  });

  it("names a rejected key, a provider error and an unreachable provider apart", async () => {
    const reason = async (fetchFn: typeof fetch) => (await checkAiHealth({ apiKey: "k", fetchFn })).json.reason;
    expect(await reason(answer(401))).toBe("key_rejected");
    expect(await reason(answer(500))).toBe("provider_error");
    expect(await reason(vi.fn().mockRejectedValue(new Error("secret detail")))).toBe("provider_unreachable");
  });

  it("fails without a key, and never calls out", async () => {
    const fetchFn = answer(200);
    const r = await checkAiHealth({ apiKey: "", fetchFn });
    expect(r.status).toBe(503);
    expect(r.json.reason).toBe("key_missing");
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
