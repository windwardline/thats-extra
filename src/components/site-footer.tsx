import Link from "next/link";
import { Container } from "@/components/ui";
import { NAV } from "@/lib/nav";
import { ThemeLamp } from "@/components/theme-lamp";

export function SiteFooter() {
  return (
    <footer className="print-hidden border-t border-line bg-surface">
      <Container className="flex flex-col gap-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display text-base font-bold text-bright">
            THAT&apos;S EXTRA<span className="text-amber">.</span>
          </p>
          <p className="mt-1 text-sm text-fog">
            Every &ldquo;Can You Just...&rdquo; Has a Price.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-11 items-center text-sm text-fog transition-colors hover:text-bright"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div>
          <ThemeLamp />
          <p className="mt-1 font-utility text-xs text-fog">
            Built for the trades. © 2026 That&apos;s Extra.
          </p>
        </div>
      </Container>
    </footer>
  );
}
