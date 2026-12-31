import Link from "next/link";
import type { ReactNode } from "react";

/** The plain page around sign-in: the name, a heading, and one thing to do. */
export function SignInFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col px-6 py-12 sm:py-20">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center self-start font-display text-base font-bold tracking-tight text-bright"
      >
        THAT&apos;S EXTRA<span className="text-amber">.</span>
      </Link>
      <h1 className="mt-6 font-display text-2xl font-semibold tracking-tight text-bright">{title}</h1>
      <div className="mt-6">{children}</div>
    </main>
  );
}
