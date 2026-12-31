import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { metadata } from "@/app/(private)/layout";
import ConfirmPage from "@/app/(private)/signin/confirm/page";
import sitemap from "@/app/sitemap";
import { NAV } from "@/lib/nav";

const { confirmLink } = vi.hoisted(() => ({ confirmLink: vi.fn() }));
vi.mock("@/app/(private)/signin/actions", () => ({ confirmLink, requestLink: vi.fn() }));

const root = join(process.cwd(), "src/app/(private)");
const pages = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => /(^|\/)page\.tsx$/.test(f));
const paths = pages.map((f) => `/${f.replace(/\/?page\.tsx$/, "")}`);

describe("private pages", () => {
  it("are kept out of search engines", () => {
    expect(pages.length).toBeGreaterThanOrEqual(2);
    expect(metadata.robots).toEqual({ index: false, follow: false });
    // The layout covers every page unless a page sets its own.
    for (const file of pages) expect(readFileSync(join(root, file), "utf8"), file).not.toMatch(/robots|pageMetadata/);
    const listed = sitemap().map((entry) => new URL(entry.url).pathname);
    for (const path of paths) expect(listed).not.toContain(path);
  });

  it("are not linked from the public menu", () => {
    for (const item of NAV) expect(paths).not.toContain(item.href);
  });

  // Mail scanners open links. Only a person pressing the button may use one up.
  it("opening a sign-in link does nothing until the button is pressed", () => {
    const html = renderToStaticMarkup(createElement(ConfirmPage));
    expect(html).toMatch(/<button[^>]*>Sign in<\/button>/);
    expect(confirmLink).not.toHaveBeenCalled();
  });
});
