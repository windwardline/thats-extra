import type { MetadataRoute } from "next";
import { NAV } from "@/lib/nav";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", ...NAV.map((item) => item.href)].map((path) => ({ url: `${SITE_URL}${path}` }));
}
