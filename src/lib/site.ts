import type { Metadata } from "next";

export const SITE_NAME = "That’s Extra";
export const SITE_URL = "https://thats-extra.windwardline.com";

/** The one address we show. Every Windward Line app shares it, so the subject names this one. */
export const HELP_EMAIL = "help@windwardline.com";
export const helpMailto = (about: "Help" | "Invitation") =>
  `mailto:${HELP_EMAIL}?subject=${encodeURIComponent(`[That's Extra] ${about}`)}`;

/** Drawn by src/app/opengraph-image.tsx, which reads its text and size here. */
export const PREVIEW_IMAGE = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Every “can you just” should come with a change order.",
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
