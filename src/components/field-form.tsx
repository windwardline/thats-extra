"use client";

import { useId } from "react";
import { CopyButton } from "@/components/copy-button";
import { buttonGhost, inputClass, labelClass } from "@/components/ui";
import { useSave } from "@/components/use-save";
import { NOT_SAVED, NO_CONNECTION, type FormState } from "@/lib/forms";

/** A form with one field. The answer appears under it. */
export function FieldForm({
  action,
  name,
  label,
  button,
  type = "text",
  maxLength,
}: {
  action: (data: FormData) => Promise<FormState>;
  name: string;
  label: string;
  button: string;
  type?: "text" | "email";
  maxLength: number;
}) {
  const id = useId();
  const { state, pending, onSubmit } = useSave(action);
  const error = state && "error" in state ? state.error : null;
  const done = state && "done" in state ? state : null;

  return (
    <form onSubmit={onSubmit} method="post" noValidate>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          name={name}
          type={type}
          maxLength={maxLength}
          autoComplete="off"
          aria-invalid={(error && error !== NOT_SAVED && error !== NO_CONNECTION) || undefined}
          aria-describedby={`${id}-answer`}
          className={`${inputClass} min-w-0 flex-[1_1_12rem]`}
        />
        <button type="submit" disabled={pending} className={`${buttonGhost} min-h-11 px-4 text-sm font-semibold text-bright`}>
          {pending ? "Saving" : button}
        </button>
      </div>
      <div id={`${id}-answer`} role="status" className="text-sm leading-relaxed text-bright">
        {error ? <p className="mt-2">{error}</p> : null}
        {done ? <p className="mt-2">{done.done}</p> : null}
      </div>
      {done?.copy ? (
        <div className="mt-2 rounded-md border border-line bg-ink p-3">
          <p className="mb-2 break-words text-sm leading-relaxed text-bright">{done.copy}</p>
          <CopyButton text={done.copy} label="the message" />
        </div>
      ) : null}
    </form>
  );
}
