import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseNotConfigured } from "@/lib/db/client";
import { checkDatabase } from "@/lib/db/health";
import type { Db } from "@/lib/db/types";
import { combineHealth, keepFor } from "@/lib/health";

const answering: Db = { transaction: (fn) => fn({ query: async () => [] }) };
let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  logged.mockRestore();
});

describe("checkDatabase", () => {
  it("is ok when a query answers", async () => {
    expect(await checkDatabase(() => answering)).toBe("ok");
  });

  it("is not_configured without DATABASE_URL", async () => {
    expect(
      await checkDatabase(() => {
        throw new DatabaseNotConfigured();
      }),
    ).toBe("not_configured");
  });

  it("is unreachable on an error, and logs no host name", async () => {
    const failing: Db = { transaction: () => Promise.reject(new Error("getaddrinfo secret-host")) };
    expect(await checkDatabase(() => failing)).toBe("unreachable");
    expect(logged).toHaveBeenCalled();
    expect(JSON.stringify(logged.mock.calls)).not.toContain("secret-host");
  });

  it("is unreachable after 5 seconds without an answer", async () => {
    vi.useFakeTimers();
    const answer = checkDatabase(() => ({ transaction: () => new Promise(() => {}) }));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await answer).toBe("unreachable");
  });
});

describe("combineHealth", () => {
  const model = { status: 200, json: { status: "ok", model: "m" } } as const;

  it("is ok only when the model and the database both are", () => {
    expect(combineHealth(model, "ok")).toEqual({ status: 200, json: { status: "ok", model: "m", database: "ok" } });
    for (const database of ["unreachable", "not_configured"] as const) {
      expect(combineHealth(model, database)).toEqual({ status: 503, json: { status: "degraded", model: "m", database } });
    }
  });

  it("keeps the model's own reason", () => {
    const down = { status: 503, json: { status: "degraded", model: "m", reason: "key_missing" } } as const;
    expect(combineHealth(down, "ok")).toEqual({ status: 503, json: { ...down.json, database: "ok" } });
  });
});

describe("keepFor", () => {
  // The daily check may be the first caller since yesterday. It must not be
  // handed yesterday's answer.
  it("asks again once an answer is too old, and answers with the new one", async () => {
    let now = 0;
    const answers = ["ok", "unreachable"];
    const check = vi.fn(async () => answers.shift());
    const health = keepFor(60_000, check, () => now);
    expect(await Promise.all([health(), health()])).toEqual(["ok", "ok"]);
    now = 59_999;
    expect(await health()).toBe("ok");
    expect(check).toHaveBeenCalledTimes(1);
    now = 60_000;
    expect(await health()).toBe("unreachable");
  });
});
