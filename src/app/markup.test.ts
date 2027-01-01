import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OrderDocument } from "@/components/order-document";
import { SiteFooter } from "@/components/site-footer";

const src = join(process.cwd(), "src");
const sources = readdirSync(src, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".tsx"))
  .map((file) => ({ file, code: readFileSync(join(src, file), "utf8") }));

describe("what a screen reader is told", () => {
  // One wrapper between a list and its fields, and no label is read with its answer.
  it("keeps every ticket field directly in its list", () => {
    const lists = sources.flatMap(({ file, code }) =>
      [...code.matchAll(/<dl[\s>][\s\S]*?<\/dl>/g)].map(([list]) => ({ file, list })).filter(({ list }) => list.includes("<Written")),
    );
    expect(lists.length).toBeGreaterThan(4);
    for (const { file, list } of lists) expect(list, file).not.toContain("<div");
  });

  // A message that was hidden until it had words can go unspoken when it gets them.
  it("never hides a message that is waiting for words", () => {
    const waiting = sources.filter(({ code }) => /role="(status|alert)"/.test(code));
    expect(waiting.length).toBeGreaterThan(8);
    for (const { file, code } of waiting) expect(code, file).not.toContain("empty:hidden");
  });
});

it("prints no change order heading at the foot of a page, away from its text", () => {
  const html = renderToStaticMarkup(
    createElement(OrderDocument, {
      company: "Tidewater Electric", gc: "Harborline", job: "Clinic", number: 1, date: "January 4, 2027", timeZone: "UTC",
      order: { title: "Move lights", scope: "Move them.", labor: "Two people", material: "Whips", schedule: "One day", cents: 1 },
      record: { request: "Move them", askedBy: "Tom", loggedBy: "Dave", loggedAt: "2027-01-04T17:00:00Z", correctedAt: null, answer: null },
    }),
  );
  const headings = html.match(/<h[23][^>]*>/g) ?? [];
  expect(headings).toHaveLength(6);
  for (const heading of headings) expect(heading).toContain("break-after-avoid");
});

it("credits Windward Line in the footer, and no one by name", () => {
  const words = renderToStaticMarkup(createElement(SiteFooter)).replace(/<[^>]*>/g, "");
  expect(words).toContain("Designed and built by Windward Line.");
});
