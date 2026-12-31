import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/wordmark";

/** A page with the name, a heading, and one thing to do. */
export function PlainFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col px-6 py-12 sm:py-20">
      <Link
        href="/"
        className="inline-flex min-h-11 items-center self-start"
      >
        <Wordmark />
      </Link>
      <h1 className="mt-6 font-display text-3xl font-bold leading-tight text-bright">{title}</h1>
      <div className="mt-6">{children}</div>
    </main>
  );
}
