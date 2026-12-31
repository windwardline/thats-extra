import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REVEAL_OBSERVER } from "@/components/reveal";

describe("scroll reveal", () => {
  // A percentage threshold can never be met by a block taller than the screen
  // allows, which left the home page's example blank on phones.
  it("reveals on first contact, whatever the block's height", () => {
    expect(REVEAL_OBSERVER.threshold).toBe(0);
  });

  it("hides content only when scripting is on and motion is welcome", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(
      /@media screen and \(scripting: enabled\) and \(prefers-reduced-motion: no-preference\)\s*\{\s*\.reveal\s*\{[^}]*opacity: 0/,
    );
    expect(css.match(/opacity: 0/g)).toHaveLength(1);
  });
});
