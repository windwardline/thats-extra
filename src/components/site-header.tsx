import Link from "next/link";
import { Container } from "@/components/ui";
import { Wordmark } from "@/components/wordmark";
import { NAV, SIGN_IN } from "@/lib/nav";

export function SiteHeader() {
  return (
    <header className="print-hidden border-b border-line">
      <Container className="flex min-h-14 sm:min-h-16 flex-wrap items-center justify-between gap-x-2">
        <Link href="/" className="inline-flex min-h-11 items-center whitespace-nowrap">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="-mx-1.5 flex sm:-mx-2 flex-wrap items-center sm:gap-2">
          {[...NAV, SIGN_IN].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-11 items-center whitespace-nowrap px-1.5 text-sm sm:px-2 sm:text-base text-bright underline-offset-4 hover:underline"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </Container>
    </header>
  );
}
