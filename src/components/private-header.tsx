import Link from "next/link";
import { signOut } from "@/app/(private)/actions";
import { Container } from "@/components/ui";
import type { Viewer } from "@/lib/auth/viewer";
import { OFFICE_NAV } from "@/lib/nav";

const item =
  "inline-flex min-h-11 items-center whitespace-nowrap rounded-md px-2 text-[0.8125rem] text-fog transition-colors hover:bg-surface hover:text-bright focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber sm:px-3 sm:text-sm";

/**
 * Shows whose account this is on every page: a link someone else sent could
 * have signed this browser in as them.
 */
export function PrivateHeader({ viewer }: { viewer: Viewer }) {
  const office = viewer.kind === "office";
  return (
    <header className="print-hidden border-b border-line bg-ink">
      <Container className="flex flex-wrap items-center justify-between gap-x-4 py-2">
        <div className="min-w-0 py-1">
          <p className="break-words font-display text-lg font-bold leading-tight text-bright">
            {office ? viewer.companyName : "That's Extra"}
          </p>
          <p className="break-all text-xs text-fog">{viewer.email}</p>
        </div>
        <div className="-mx-2 flex flex-wrap items-center">
          {office ? (
            <nav aria-label="Main" className="flex flex-wrap items-center">
              {OFFICE_NAV.map(({ href, label }) => (
                <Link key={href} href={href} className={item}>
                  {label}
                </Link>
              ))}
            </nav>
          ) : null}
          <form action={signOut}>
            <button type="submit" className={item}>
              Sign out
            </button>
          </form>
        </div>
      </Container>
    </header>
  );
}
