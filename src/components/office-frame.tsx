import Link from "next/link";
import type { ReactNode } from "react";
import { PrivateHeader } from "@/components/private-header";
import { Container, SkipLink } from "@/components/ui";
import type { OfficeViewer } from "@/lib/auth/viewer";
import { PAUSED } from "@/lib/forms";

/** Every office page: whose account it is, whether it is paused, and a heading. */
export function OfficeFrame({
  viewer,
  title,
  back,
  aside,
  wide,
  children,
}: {
  viewer: OfficeViewer;
  title: string;
  /** The page this one belongs under. */
  back?: { href: string; label: string };
  aside?: ReactNode;
  /** Room for a second column. */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <SkipLink />
      <PrivateHeader viewer={viewer} />
      <Container className="flex-1 py-6 sm:py-8">
        <main id="main" tabIndex={-1} className={`outline-none ${wide ? "" : "max-w-3xl"}`}>
          {viewer.suspended ? (
            <p className="print-hidden mb-6 rounded border border-amber/50 bg-amber/10 px-4 py-3 text-sm leading-relaxed text-bright">
              {PAUSED}
            </p>
          ) : null}
          {back ? (
            <Link href={back.href} className="print-hidden mb-1 inline-flex min-h-11 items-center break-words text-sm font-medium text-fog underline underline-offset-4 hover:text-bright">
              Back to {back.label}
            </Link>
          ) : null}
          <div className="print-hidden flex flex-wrap items-center justify-between gap-3">
            <h1 tabIndex={-1} className="min-w-0 break-words font-display text-3xl font-bold leading-tight text-bright">{title}</h1>
            {aside}
          </div>
          <div className="mt-6">{children}</div>
        </main>
      </Container>
    </>
  );
}
