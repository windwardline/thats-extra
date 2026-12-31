import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { REVEAL_OBSERVER, Reveal } from "@/components/reveal";

describe("scroll reveal", () => {
  // A percentage threshold can never be met by a block taller than the screen
  // allows, which left the home page's example blank on phones.
  it("reveals on first contact, whatever the block's height", () => {
    expect(REVEAL_OBSERVER.threshold).toBe(0);
  });

  // Content is visible unless a running script has chosen to animate it, so a
  // blocked or crashed bundle, a printer and reduced motion all show everything.
  it("hides nothing until the script marks a block as waiting", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(
      /@media screen and \(prefers-reduced-motion: no-preference\)\s*\{[\s\S]*?\.reveal\.is-waiting\s*\{[^}]*opacity: 0/,
    );
    expect(css.match(/opacity: 0;/g)).toHaveLength(1);
    expect(renderToStaticMarkup(createElement(Reveal, null, "text"))).not.toContain("is-waiting");
  });
});

describe("print", () => {
  it("prints dark text whichever theme was chosen", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    const print = css.slice(css.indexOf("@media print"));
    expect(print).toMatch(/:root:root\s*\{[^}]*--color-bright: #111111;[^}]*--color-fog: #444444;/);
  });
});
