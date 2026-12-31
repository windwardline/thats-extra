import { describe, expect, it } from "vitest";
import { alt } from "@/app/opengraph-image";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { NAV } from "@/lib/nav";
import { SITE_URL, pageMetadata } from "@/lib/site";

describe("site metadata", () => {
  it("gives each page its own canonical address and preview text", () => {
    const m = pageMetadata({ path: "/demo", title: "Demo", description: "Try it." });
    expect(m.alternates?.canonical).toBe("/demo");
    expect(m.openGraph).toMatchObject({
      title: "Demo",
      description: "Try it.",
      url: "/demo",
      siteName: "That's Extra",
    });
    expect(m.twitter).toMatchObject({ card: "summary_large_image" });
  });

  // A page that sets its own preview text replaces the inherited block, image
  // included, so each page has to name the image itself.
  it("keeps the preview image on every page", () => {
    const m = pageMetadata({ path: "/demo", title: "Demo", description: "Try it." });
    const image = { url: "/opengraph-image", width: 1200, height: 630, alt };
    expect(m.openGraph).toMatchObject({ images: [image] });
    expect(m.twitter).toMatchObject({ images: [image] });
  });

  it("lists the home page and every menu page in the sitemap", () => {
    expect(sitemap().map((p) => p.url)).toEqual([
      `${SITE_URL}/`,
      ...NAV.map((n) => `${SITE_URL}${n.href}`),
    ]);
  });

  it("points crawlers at the sitemap and away from the API", () => {
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: "/api/" },
      sitemap: `${SITE_URL}/sitemap.xml`,
    });
  });
});
