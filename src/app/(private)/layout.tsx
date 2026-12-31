import type { Metadata } from "next";

// Covers every page below. None may set its own robots.
export const metadata: Metadata = {
  title: "That's Extra",
  description: "Private pages for That's Extra offices.",
  robots: { index: false, follow: false },
};

// Never saved at build time: a build with sign-in switched off would save
// every page as a redirect to /signin.
export const dynamic = "force-dynamic";

export default function PrivateLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <noscript>
        <p className="border-b border-line bg-surface px-6 py-3 text-sm text-bright">
          These pages need JavaScript. Turn it on in your browser, then reload.
        </p>
      </noscript>
      {children}
    </>
  );
}
