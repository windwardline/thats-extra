import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = join(process.cwd(), "src");
const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));

describe("text size", () => {
  // Text set in pixels ignores a reader who has asked their browser for larger text.
  it("follows the reader's own setting everywhere", () => {
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) expect(readFileSync(join(src, file), "utf8"), file).not.toMatch(/text-\[[\d.]+px\]/);
  });
});
