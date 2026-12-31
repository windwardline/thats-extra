import { redirect } from "next/navigation";
import { describe, expect, it, vi } from "vitest";
import { saveOnce, stampId } from "@/components/use-save";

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

describe("stampId", () => {
  const form = (name: string) => {
    const data = new FormData();
    data.set("name", name);
    return data;
  };

  it("repeats the id for a retry, and changes it when what was typed changes", () => {
    const first = stampId(null, form("Acme"));
    const retry = stampId(first, form("Acme"));
    const edited = stampId(retry, form("Acme Electric"));
    expect(retry.id).toBe(first.id);
    expect(edited.id).not.toBe(first.id);
  });

  it("puts the id in the form", () => {
    const data = form("Acme");
    expect(data.get("id")).toBeNull();
    const { id } = stampId(null, data);
    expect(data.get("id")).toBe(id);
    expect(data.get("id")).toMatch(/^[0-9a-f-]{36}$/);
  });
});
