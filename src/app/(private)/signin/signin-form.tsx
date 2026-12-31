"use client";

import { useActionState, useEffect, useRef } from "react";
import { requestLink } from "@/app/(private)/signin/actions";
import { buttonPrimary, inputClass, labelClass } from "@/components/ui";

const MESSAGES = {
  sent: "If that address has access, a sign-in link is on its way. It works once and expires in 15 minutes.",
  invalid: "Enter an email address, like name@company.com.",
  limited: "Too many tries. Wait 15 minutes, then ask for a new link.",
  unavailable: "Sign-in isn't working right now. Try again in a few minutes.",
};

export function SignInForm() {
  const [state, action, pending] = useActionState(requestLink, null);
  const input = useRef<HTMLInputElement>(null);
  const invalid = state?.answer === "invalid";

  useEffect(() => {
    if (state?.answer === "invalid") input.current?.focus();
  }, [state]);

  return (
    <form action={action} noValidate>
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
        // React clears the form after an action. Keep what was typed.
        key={state?.email}
        defaultValue={state?.email}
        aria-invalid={invalid || undefined}
        aria-describedby="signin-message"
        className={inputClass}
      />
      <button type="submit" disabled={pending} className={`${buttonPrimary} mt-4 min-h-11 w-full px-5 text-sm font-semibold`}>
        {pending ? "Sending" : "Email me a link"}
      </button>
      <p id="signin-message" role="status" className="mt-4 text-sm leading-relaxed text-bright">
        {state && !pending ? MESSAGES[state.answer] : null}
      </p>
    </form>
  );
}
