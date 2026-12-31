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
    expect(NAV.map((n) => n.href)).toEqual(["/how-it-works", "/demo"]);
  });

  it("keeps the theme control out of the header and in the footer", () => {
    expect(header()).not.toContain('aria-label="Theme"');
    expect(footer()).toContain('aria-label="Theme"');
  });

  it("wraps the menu instead of scrolling it sideways", () => {
    expect(header()).toMatch(/<nav[^>]*flex-wrap/);
    expect(header()).not.toContain("overflow-x-auto");
  });

  it("lets an office find the way in, and anyone find what is kept", () => {
    for (const html of [header(), footer()]) expect(html).toContain('href="/signin"');
    expect(footer()).toContain('href="/privacy"');
  });

  it("sends the old address of How it works to the new one", async () => {
    expect(await nextConfig.redirects?.()).toContainEqual({ source: "/workflow", destination: "/how-it-works", permanent: true });
  });

  it("sends retired pages home, and can be undone", async () => {
    const redirects = (await nextConfig.redirects?.()) ?? [];
    for (const source of ["/proposal", "/contract"]) {
      expect(redirects).toContainEqual({ source, destination: "/", permanent: false });
    }
  });
});
