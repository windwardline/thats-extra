import Link from "next/link";
import { Container } from "@/components/ui";
import { NAV } from "@/lib/nav";

export function SiteHeader() {
  return (
    <header className="print-hidden sticky top-0 z-50 border-b border-line bg-ink/90 backdrop-blur">
      <Container className="flex min-h-16 flex-wrap items-center justify-between gap-x-2">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center whitespace-nowrap font-display text-base font-bold tracking-tight text-bright sm:text-lg"
        >
          THAT&apos;S EXTRA<span className="text-amber">.</span>
        </Link>
        <nav aria-label="Main" className="-mr-2 flex flex-wrap items-center sm:-mr-3 sm:gap-2">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-2 text-[0.8125rem] text-fog transition-colors hover:bg-surface hover:text-bright sm:px-3 sm:text-sm"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </Container>
    </header>
  );
}
