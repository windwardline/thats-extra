import type { Metadata } from "next";

export const SITE_NAME = "That's Extra";
export const SITE_URL = "https://thats-extra.windwardline.com";

/** Drawn by src/app/opengraph-image.tsx, which reads its text and size here. */
export const PREVIEW_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Every “Can You Just...” Should Come With a Change Order.",
};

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
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      url: path,
      title,
      description,
      images: [PREVIEW_IMAGE],
    },
    twitter: { card: "summary_large_image", title, description, images: [PREVIEW_IMAGE] },
  };
}
