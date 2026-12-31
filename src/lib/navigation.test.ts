import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { NAV } from "@/lib/nav";

const header = () => renderToStaticMarkup(createElement(SiteHeader));
const footer = () => renderToStaticMarkup(createElement(SiteFooter));

describe("navigation", () => {
  it("lists only public product pages", () => {
    expect(NAV.map((n) => n.href)).toEqual(["/demo", "/workflow"]);
  });

  it("keeps the theme control out of the header and in the footer", () => {
    expect(header()).not.toContain('aria-label="Theme"');
    expect(footer()).toContain('aria-label="Theme"');
  });

  it("wraps the menu instead of scrolling it sideways", () => {
    expect(header()).toMatch(/<nav[^>]*flex-wrap/);
    expect(header()).not.toContain("overflow-x-auto");
  });

  it("sends retired pages home, and can be undone", async () => {
    const redirects = (await nextConfig.redirects?.()) ?? [];
    for (const source of ["/proposal", "/contract"]) {
      expect(redirects).toContainEqual({ source, destination: "/", permanent: false });
    }
  });
});
