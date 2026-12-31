"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { confirmLink } from "@/app/(private)/signin/actions";
import { buttonGhost, buttonPrimary } from "@/components/ui";
import type { ConfirmAnswer } from "@/lib/auth/confirm";

/**
 * Mail scanners open links, so opening this page uses nothing up. The token
 * follows the # in the address, which browsers never send to a server, so no
 * log holds it.
 */
export function ConfirmForm() {
  const [answer, setAnswer] = useState<ConfirmAnswer | null>(null);
  const [pending, start] = useTransition();
  const button = "min-h-11 w-full px-5 text-sm font-semibold";

  if (answer === "expired") {
    return (
      <div role="alert">
        <p className="text-sm leading-relaxed text-bright">This link has expired or was already used.</p>
        <Link href="/signin" className={`${buttonPrimary} ${button} mt-4`}>
          Get a new link
        </Link>
      </div>
    );
  }
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setAnswer(await confirmLink(window.location.hash.slice(1))))}
        className={`${answer ? buttonGhost : buttonPrimary} ${button}`}
      >
        {pending ? "Signing in" : "Sign in"}
      </button>
      <p role="status" className="mt-4 text-sm leading-relaxed text-bright">
        {answer === "unavailable" && !pending
          ? "Sign-in isn't working right now. Try again in a few minutes."
          : null}
      </p>
    </>
  );
}
