import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import * as layout from "@/app/(private)/layout";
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
    expect(layout.metadata.robots).toEqual({ index: false, follow: false });
    // The layout covers every page unless a page sets its own.
    for (const file of pages) expect(readFileSync(join(root, file), "utf8"), file).not.toMatch(/robots|pageMetadata/);
    const listed = sitemap().map((entry) => new URL(entry.url).pathname);
    for (const path of paths) expect(listed).not.toContain(path);
  });

  // Built with sign-in switched off, a page would otherwise be saved as a
  // redirect to /signin, and stay one after sign-in was switched on.
  it("are worked out for each request, never saved at build time", () => {
    expect((layout as { dynamic?: string }).dynamic).toBe("force-dynamic");
    for (const file of pages) expect(readFileSync(join(root, file), "utf8"), file).not.toMatch(/export const dynamic/);
  });

  // The sign-in page itself is linked, so an office can find the way in.
  it("are not linked from any public page", () => {
    for (const item of NAV) expect(paths).not.toContain(item.href);
    const open = readdirSync(join(process.cwd(), "src/app/(public)"), { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => join(process.cwd(), "src/app/(public)", f));
    const shared = ["site-header", "site-footer", "demo-play"].map((f) => join(process.cwd(), "src/components", `${f}.tsx`));
    expect(open.length).toBeGreaterThanOrEqual(5);
    for (const file of [...open, ...shared]) expect(readFileSync(file, "utf8"), file).not.toMatch(/["'`]\/(app|owner|j|c)\b/);
  });

  // Mail scanners open links. Only a person pressing the button may use one up.
  it("opening a sign-in link does nothing until the button is pressed", () => {
    const html = renderToStaticMarkup(createElement(ConfirmPage));
    expect(html).toMatch(/<button[^>]*>Sign in<\/button>/);
    expect(confirmLink).not.toHaveBeenCalled();
  });
});
