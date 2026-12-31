import { describe, expect, it, vi } from "vitest";
import { alt } from "@/app/opengraph-image";
import { metadata as demo } from "@/app/(public)/demo/page";
import { metadata as home } from "@/app/(public)/page";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { metadata as how } from "@/app/(public)/how-it-works/page";
import { metadata as privacy } from "@/app/(public)/privacy/page";
import { NAV, PRIVACY } from "@/lib/nav";
import { SITE_URL, pageMetadata } from "@/lib/site";

vi.mock("@/app/(public)/demo/actions", () => ({ draftForDemo: vi.fn() }));

describe("site metadata", () => {
  it("gives each page its own canonical address and preview text", () => {
    const m = pageMetadata({ path: "/demo", title: "Demo", description: "Try it." });
    expect(m.alternates?.canonical).toBe("/demo");
    expect(m.openGraph).toMatchObject({
      title: "Demo",
      description: "Try it.",
      url: "/demo",
      siteName: "That’s Extra",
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

  it("is used by every page, each with its own address", () => {
    for (const [path, m] of Object.entries({ "/": home, "/demo": demo, "/how-it-works": how, "/privacy": privacy })) {
      expect(m.alternates?.canonical, path).toBe(path);
      expect(m.openGraph?.images, path).toHaveLength(1);
    }
  });

  it("lists the home page and every menu page in the sitemap", () => {
    expect(sitemap().map((p) => p.url)).toEqual([
      `${SITE_URL}/`,
      ...NAV.map((n) => `${SITE_URL}${n.href}`),
      `${SITE_URL}${PRIVACY.href}`,
    ]);
  });

  it("points crawlers at the sitemap and away from the API", () => {
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: "/api/" },
      sitemap: `${SITE_URL}/sitemap.xml`,
    });
  });
});
