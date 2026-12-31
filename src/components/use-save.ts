"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition, type SubmitEvent } from "react";
import { NO_CONNECTION, type FormState } from "@/lib/forms";

type Stamp = { id: string; typed: string };

/**
 * Gives a new record its id before it is sent. A retry of the same words
 * repeats the id, so a lost answer cannot add the record twice.
 */
export function stampId(last: Stamp | null, data: FormData): Stamp {
  data.delete("id");
  const typed = JSON.stringify([...data.entries()]);
  const stamp = last?.typed === typed ? last : { id: crypto.randomUUID(), typed };
  data.set("id", stamp.id);
  return stamp;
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
  const stamp = useRef<Stamp | null>(null);

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    stamp.current = stampId(stamp.current, data);
    start(async () => {
      const next = await saveOnce(() => save(data));
      setState(next);
      if (next && "error" in next) {
        const field = next.field && form.elements.namedItem(next.field);
        const target = field instanceof HTMLElement ? field : form.querySelector<HTMLElement>("input:not([type=hidden])");
        target?.focus();
      } else {
        stamp.current = null;
        form.reset();
      }
    });
  }

  return { state, pending, onSubmit };
}
