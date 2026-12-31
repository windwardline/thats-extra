import type { ReactNode } from "react";
import { PrivateHeader } from "@/components/private-header";
import { Container } from "@/components/ui";
import type { OfficeViewer } from "@/lib/auth/viewer";
import { PAUSED } from "@/lib/forms";

/** Every office page: whose account it is, whether it is paused, and a heading. */
export function OfficeFrame({
  viewer,
  title,
  aside,
  children,
}: {
  viewer: OfficeViewer;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <PrivateHeader viewer={viewer} />
      <Container className="flex-1 py-8">
        <main className="max-w-3xl">
          {viewer.suspended ? (
            <p className="mb-6 rounded-md border border-amber/50 bg-amber/10 px-4 py-3 text-sm leading-relaxed text-bright">
              {PAUSED}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 tabIndex={-1} className="min-w-0 break-words font-display text-2xl font-semibold tracking-tight text-bright">{title}</h1>
            {aside}
          </div>
          <div className="mt-6">{children}</div>
        </main>
      </Container>
    </>
  );
}
