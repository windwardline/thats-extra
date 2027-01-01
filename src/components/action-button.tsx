"use client";

import { useId, useRef, useState, useTransition, type MouseEvent } from "react";
import { buttonGhost, buttonPrimary } from "@/components/ui";
import { saveOnce, useFocusBack, useFocusHome } from "@/components/use-save";
import type { FormState } from "@/lib/forms";

const size = "min-h-11 px-4 text-sm font-semibold";

/** A button that makes one change. With `ask`, it asks before it does. */
export function ActionButton({
  action,
  label,
  name,
  ask,
}: {
  action: () => Promise<FormState>;
  label: string;
  /** What it acts on, for a screen reader, where a page repeats the label. */
  name?: string;
  ask?: { title: string; body: string };
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const saved = useFocusHome();
  const opener = useRef<HTMLButtonElement>(null);
  const back = useFocusBack(pending);

  function run(event: MouseEvent<HTMLButtonElement>) {
    const pressed = event.currentTarget;
    start(async () => {
      const answer = await saveOnce(action);
      const failed = answer && "error" in answer ? answer.error : null;
      setError(failed);
      saved.current = !failed;
      back.current = failed ? pressed : opener.current;
      if (!failed) dialog.current?.close();
    });
  }

  const problem = (
    <p role="status" className="text-sm leading-relaxed text-bright">
      {error}
    </p>
  );
  return (
    <>
      <button
        ref={opener}
        type="button"
        disabled={pending}
        aria-label={name ? `${label} ${name}` : undefined}
        onClick={(event) => {
          setError(null);
          if (ask) dialog.current?.showModal();
          else run(event);
        }}
        className={`${buttonGhost} ${size}`}
      >
        {pending && !ask ? "Saving" : label}
      </button>
      {ask ? (
        <dialog
          ref={dialog}
          aria-labelledby={`${id}-title`}
          aria-describedby={`${id}-body`}
          className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded border border-line bg-surface p-6 text-bright backdrop:bg-black/60"
        >
          <h2 id={`${id}-title`} className="break-words font-display text-2xl font-bold leading-tight">
            {ask.title}
          </h2>
          <p id={`${id}-body`} className="mt-2 text-base leading-relaxed">
            {ask.body}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => dialog.current?.close()} className={`${buttonGhost} ${size}`}>
              Cancel
            </button>
            <button type="button" disabled={pending} onClick={run} className={`${buttonPrimary} ${size}`}>
              {pending ? "Saving" : label}
            </button>
          </div>
          <div className="mt-3">{problem}</div>
        </dialog>
      ) : (
        problem
      )}
    </>
  );
}
