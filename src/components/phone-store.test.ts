import { afterEach, expect, it, vi } from "vitest";
import { clearDraft, keptId, store, stored } from "@/components/phone-store";

const memory = () => {
  const kept = new Map<string, string>();
  return {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
};
afterEach(() => vi.unstubAllGlobals());

it("an unsaved extra keeps its id through a reload, and the next one gets its own", () => {
  vi.stubGlobal("localStorage", memory());
  store("draft", "request=Move+12");
  expect(keptId("draft", "first")).toBe("first");
  // The page was reloaded, so the form made another id.
  expect(keptId("draft", "second")).toBe("first");
  clearDraft("draft");
  expect(stored("draft")).toBe("");
  expect(keptId("draft", "third")).toBe("third");
});

it("still works where the browser keeps nothing", () => {
  vi.stubGlobal("localStorage", {
    getItem: () => { throw new Error("no"); },
    setItem: () => { throw new Error("no"); },
    removeItem: () => { throw new Error("no"); },
  });
  expect(keptId("draft", "first")).toBe("first");
  clearDraft("draft");
});
