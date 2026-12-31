"use client";

import { useRef, useState, useTransition, type SubmitEvent } from "react";
import { requestLink } from "@/app/(private)/signin/actions";
import { buttonPrimary, inputClass, labelClass } from "@/components/ui";
import type { SignInAnswer } from "@/lib/auth/request";

const MESSAGES: Record<SignInAnswer, string> = {
  sent: "If that address has access, a sign-in link is on its way. It works once and expires in 15 minutes.",
  invalid: "Enter an email address, like name@company.com.",
  limited: "Too many tries. Wait 15 minutes, then ask for a new link.",
  unavailable: "Sign-in isn't working right now. Try again in a few minutes.",
};

export function SignInForm() {
  const [answer, setAnswer] = useState<SignInAnswer | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  // Not a form action: React would empty the field after each try.
  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    start(async () => {
      const next = await requestLink(data).catch((): SignInAnswer => "unavailable");
      setAnswer(next);
      if (next === "invalid") input.current?.focus();
    });
  }

  return (
    <form onSubmit={onSubmit} method="post" noValidate>
      <label htmlFor="email" className={labelClass}>
        Work email
      </label>
      <input
        ref={input}
        id="email"
        name="email"
        type="email"
        autoComplete="email"
        maxLength={254}
        aria-invalid={answer === "invalid" || undefined}
        aria-describedby="signin-message"
        className={inputClass}
      />
      <button type="submit" disabled={pending} className={`${buttonPrimary} mt-4 min-h-11 w-full px-5 text-sm font-semibold`}>
        {pending ? "Sending" : "Email me a link"}
      </button>
      <p id="signin-message" role="status" className="mt-4 text-sm leading-relaxed text-bright">
        {answer && !pending ? MESSAGES[answer] : null}
      </p>
    </form>
  );
}
