import type { Metadata } from "next";

// The address of each page here is its key. Nothing may index it or pass it on.
export const metadata: Metadata = {
  title: "That’s Extra",
  description: "A record of extra work on a construction job.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  openGraph: { title: "Extra work on your job", description: "Open to read it and answer.", siteName: "That’s Extra" },
};
export const dynamic = "force-dynamic";

export default function LinkLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-5 sm:py-10">
      <noscript>
        <p className="mb-4 text-sm text-bright">This page needs JavaScript. Turn it on in your browser, then reload.</p>
      </noscript>
      {children}
    </main>
  );
}
