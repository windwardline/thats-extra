"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition, type SubmitEvent } from "react";
import { NO_CONNECTION, type FormState } from "@/lib/forms";

/**
 * Gives a new record its id before it is sent. It stays the same until the
 * save works, so a lost answer and a second try cannot add the record twice.
 */
export function withId(last: string | null, data: FormData): string {
  const id = last ?? crypto.randomUUID();
  data.set("id", id);
  return id;
}

/** Runs a Server Action, and answers when the connection drops. */
export async function saveOnce(save: () => Promise<FormState>): Promise<FormState> {
  try {
    return await save();
  } catch (err) {
    unstable_rethrow(err);
    console.error(err);
    return { error: NO_CONNECTION };
  }
}

/**
 * Sends a form without React's own form reset, which would empty it after a
 * failed save. It is emptied here, and only once the save worked.
 */
export function useSave(save: (data: FormData) => Promise<FormState>) {
  const [state, setState] = useState<FormState>(null);
  const [pending, start] = useTransition();
  const id = useRef<string | null>(null);

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    id.current = withId(id.current, data);
    start(async () => {
      const next = await saveOnce(() => save(data));
      setState(next);
      if (next && "error" in next) {
        const field = next.field && form.elements.namedItem(next.field);
        const target = field instanceof HTMLElement ? field : form.querySelector<HTMLElement>("input:not([type=hidden])");
        target?.focus();
      } else {
        id.current = null;
        form.reset();
      }
    });
  }

  return { state, pending, onSubmit };
}
