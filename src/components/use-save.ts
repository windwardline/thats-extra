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

/** Runs a Server Action, and answers with `lost` when the connection drops. */
export async function saveOnce<T>(save: () => Promise<T>, lost: string = NO_CONNECTION): Promise<T | { error: string; field?: string }> {
  try {
    return await save();
  } catch (err) {
    unstable_rethrow(err);
    console.error(err);
    return { error: lost };
  }
}

/**
 * Sends a form without React's own form reset, which would empty it after a
 * failed save. It is emptied here, and only once the save worked.
 */
export function useSave<T extends object | null = FormState>(
  save: (data: FormData) => Promise<T>,
  onSaved?: (answer: T) => void,
  /** A form that edits a record keeps what it shows. */
  { keep = false }: { keep?: boolean } = {},
) {
  const [state, setState] = useState<T | { error: string; field?: string } | null>(null);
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
        const name = (next as { field?: string }).field ?? "";
        const field = form.elements.namedItem(name);
        const target = field instanceof HTMLElement ? field : form.querySelector<HTMLElement>("input:not([type=hidden]), textarea");
        target?.focus();
      } else {
        id.current = null;
        if (!keep) form.reset();
        onSaved?.(next as T);
      }
    });
  }

  return { state, pending, onSubmit };
}
