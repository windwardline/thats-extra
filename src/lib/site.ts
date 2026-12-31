import type { Metadata } from "next";

export const SITE_NAME = "That's Extra";
export const SITE_URL = "https://thats-extra.windwardline.com";

/** Title, canonical address and link-preview text for one page. */
export function pageMetadata({
  path,
  title,
  description,
}: {
  path: string;
  title: string;
  description: string;
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: SITE_NAME, url: path, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}
