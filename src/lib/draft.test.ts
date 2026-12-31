import { afterEach, describe, expect, it, vi } from "vitest";
import { draftFromTemplate, draftWording, problemWith, type DraftInput } from "@/lib/draft";

const note: DraftInput = {
  trade: "electrical",
  request: "Move 12 fixtures 6 ft along 1,400 ft of new ceiling grid",
  location: "Level 3",
};
const good = { title: "Relocate 12 fixtures, level 3", scope: "Relocate 12 fixtures 6 ft on level 3. Covers 1400 ft of grid." };
const allowAi = async () => true;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("a draft from the model", () => {
  it("passes when it only repeats the note", () => {
    expect(problemWith(good, note)).toBeNull();
  });

  it.each([
    ["a number nobody entered", { ...good, scope: "Relocate 14 fixtures on level 3." }],
    ["a price nobody entered", { ...good, scope: "Relocate 12 fixtures for $6." }],
    ["a placeholder", { ...good, scope: "Relocate 12 fixtures. Contact [Phone]." }],
    ["a number nobody entered", { ...good, scope: "Relocate four fixtures on level 3." }],
    ["a claim that someone agreed", { ...good, scope: "Relocate 12 fixtures as approved by the GC." }],
    ["a claim that someone agreed", { ...good, scope: "Relocate 12 fixtures with the GC’s approval." }],
    ["a claim that someone agreed", { ...good, scope: "Relocate 12 fixtures, signed off by the superintendent." }],
  ])("is refused for %s", (problem, wording) => {
    expect(problemWith(wording, note)).toBe(problem);
  });

  it("may write a number as a word or in digits", () => {
    const words = { ...note, request: "Move three lights 6 ft", location: "" };
    expect(problemWith({ title: "Relocate 3 lights", scope: "Relocate 3 lights by 6 ft." }, words)).toBeNull();
    expect(problemWith({ title: "Relocate three lights", scope: "Relocate three lights by six ft." }, words)).toBeNull();
  });

  it("is refused for losing an equipment tag or sheet number", () => {
    const tagged = { ...note, request: "Drop the duct for SA-3 below the main, see M2.1", location: "" };
    const scope = "Lower the duct below the main, per M2.1.";
    expect(problemWith({ title: "Lower duct", scope }, tagged)).toBe("a tag left out");
    expect(problemWith({ title: "Lower duct for sa 3", scope }, tagged)).toBeNull();
  });

  it("gives way to the template when it is refused, fails, or is over the limit", async () => {
    vi.stubEnv("GROQ_API_KEY", "x");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const template = { ...draftFromTemplate(note), source: "template" };
    const ai = vi.fn(async () => good);
    expect(await draftWording(note, { allowAi, ai })).toEqual({ ...good, source: "ai" });
    expect(await draftWording(note, { allowAi, ai: () => Promise.reject(new Error("down")) })).toEqual(template);
    expect(await draftWording(note, { allowAi: async () => false, ai })).toEqual(template);
    expect(await draftWording(note, { allowAi: () => Promise.reject(new Error("no database")), ai })).toEqual(template);
    expect(ai).toHaveBeenCalledTimes(1);
  });

  it("is never asked for without a key", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    const ai = vi.fn();
    expect((await draftWording(note, { allowAi, ai })).source).toBe("template");
    expect(ai).not.toHaveBeenCalled();
  });
});

describe("the template", () => {
  it("adds nothing to the note, and leaves out what is empty", () => {
    expect(problemWith(draftFromTemplate(note), note)).toBeNull();
    const bare = draftFromTemplate({ ...note, location: "" });
    expect(bare).toEqual({ title: note.request, scope: `${note.request}.` });
  });

  it("shortens a long title at a word", () => {
    const { title } = draftFromTemplate({ ...note, request: "relocate ".repeat(30).trim() });
    expect(title).toMatch(/^(relocate )+relocate…$/);
    expect(title.length).toBeLessThanOrEqual(81);
  });
});
