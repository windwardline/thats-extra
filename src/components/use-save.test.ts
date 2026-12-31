import { redirect } from "next/navigation";
import { describe, expect, it, vi } from "vitest";
import { saveOnce, withId } from "@/components/use-save";

describe("saveOnce", () => {
  it("reports a dropped connection as a failed save, so the form keeps what was typed", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const answer = await saveOnce(() => Promise.reject(new TypeError("Failed to fetch")));
    expect(answer).toEqual({ error: "That didn't save. Check your connection, then try again." });
    logged.mockRestore();
  });

  it("lets a redirect through", async () => {
    await expect(saveOnce(async () => redirect("/app"))).rejects.toMatchObject({
      digest: expect.stringContaining("/app"),
    });
  });
});

describe("withId", () => {
  it("sends the same id until the save works, so a retry cannot add a second record", () => {
    const first = new FormData();
    const id = withId(null, first);
    expect(first.get("id")).toBe(id);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    const retry = new FormData();
    expect(withId(id, retry)).toBe(id);
    expect(retry.get("id")).toBe(id);
  });
});
