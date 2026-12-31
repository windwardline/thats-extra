import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateSamplePackage } from "@/lib/generator";
import { MIDTOWN_SCENARIO } from "@/lib/sample-scenario";

const generate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/groq", () => ({ generateWithGroq: generate }));

const fetchFn = vi.fn();

beforeEach(() => {
  vi.resetModules();
  generate.mockReset().mockResolvedValue(generateSamplePackage(MIDTOWN_SCENARIO));
  fetchFn.mockReset().mockResolvedValue(new Response("ok"));
  vi.stubGlobal("fetch", fetchFn);
  vi.stubEnv("GROQ_API_KEY", "gsk-test");
  vi.stubEnv("ZAPIER_WEBHOOK_URL", "https://hooks.example.test/catch");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const request = (body: string, ip = "203.0.113.1") =>
  new Request("http://localhost/api/generate", { method: "POST", body, headers: { "x-real-ip": ip } });
const report = JSON.stringify(MIDTOWN_SCENARIO);

describe("POST /api/generate", () => {
  it("never calls an outside automation, even with a webhook configured", async () => {
    const { POST } = await import("./route");
    const res = await POST(request(report));
    expect(await res.json()).toMatchObject({ source: "groq", limited: false });
    vi.stubEnv("GROQ_API_KEY", "");
    expect(await (await POST(request(report))).json()).toMatchObject({ source: "sample" });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("answers from the sample, without a model call, once a client is over its limit", async () => {
    const { POST } = await import("./route");
    for (let i = 0; i < 5; i++) await POST(request(report));
    const res = await POST(request(report));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ source: "sample", limited: true });
    expect(generate).toHaveBeenCalledTimes(5);
    expect(await (await POST(request(report, "203.0.113.2"))).json()).toMatchObject({ source: "groq" });
  });

  it("does not spend a client's limit on invalid reports", async () => {
    const { POST } = await import("./route");
    for (let i = 0; i < 6; i++) expect((await POST(request("{}"))).status).toBe(400);
    expect(await (await POST(request(report))).json()).toMatchObject({ source: "groq" });
  });

  it("400s on malformed JSON and on an oversized body", async () => {
    const { POST } = await import("./route");
    expect((await POST(request("{"))).status).toBe(400);
    const padded = JSON.stringify({ ...MIDTOWN_SCENARIO, padding: "x".repeat(40_000) });
    expect((await POST(request(padded))).status).toBe(400);
    expect(generate).not.toHaveBeenCalled();
  });
});
