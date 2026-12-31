import type { MetadataRoute } from "next";
import { NAV, PRIVACY } from "@/lib/nav";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", ...NAV.map((item) => item.href), PRIVACY.href].map((path) => ({ url: `${SITE_URL}${path}` }));
}
