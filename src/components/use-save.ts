"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type SubmitEvent } from "react";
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

const focusHome = () => document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });

/**
 * A saved change can take its own button off the page. Set the ref once it has
 * saved, and focus goes to the page's heading, not the top of the document.
 */
export function useFocusHome() {
  const saved = useRef(false);
  useEffect(() => {
    return () => {
      // Read on the way out, when it says whether this is what took the button away.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      if (saved.current && document.activeElement === document.body) {
        focusHome();
      }
    };
  }, []);
  return saved;
}

/**
 * A button that is off while it saves loses focus. Put the button in the ref
 * and focus comes back to it, or to the page's heading if it has gone.
 */
export function useFocusBack(pending: boolean) {
  const button = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (pending || !button.current) return;
    if (document.activeElement === document.body) button.current.focus({ preventScroll: true });
    if (document.activeElement === document.body) focusHome();
    button.current = null;
  }, [pending]);
  return button;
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
  const saved = useFocusHome();
  const pressedRef = useFocusBack(pending);

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    id.current = withId(id.current, data);
    pressedRef.current = form.querySelector<HTMLElement>("button[type=submit]");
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
        saved.current = true;
        if (!keep) form.reset();
        onSaved?.(next as T);
      }
    });
  }

  return { state, pending, onSubmit };
}
