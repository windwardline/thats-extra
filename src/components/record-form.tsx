"use client";

import { useId, type ReactNode } from "react";
import { buttonGhost, buttonPrimary, inputClass, labelClass } from "@/components/ui";
import { useSave } from "@/components/use-save";
import type { FormState } from "@/lib/forms";

export type Field = {
  name: string;
  label: string;
  value?: string;
  kind?: "line" | "lines" | "date" | "money" | "check" | "choice";
  options?: { value: string; label: string }[];
  rows?: number;
  maxLength?: number;
  half?: boolean;
};

/** The office's plain forms: some fields, one button, one answer. */
export function RecordForm({
  action,
  fields,
  button,
  primary,
  keep,
  children,
}: {
  action: (data: FormData) => Promise<FormState>;
  fields: Field[];
  button: string;
  primary?: boolean;
  /** Keep what was typed after it saves, for forms that edit a record. */
  keep?: boolean;
  children?: ReactNode;
}) {
  const base = useId();
  const { state, pending, onSubmit } = useSave<FormState>(action, undefined, { keep });
  const failed = state && "error" in state ? state : null;
  return (
    <form onSubmit={onSubmit} method="post" noValidate autoComplete="off">
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(({ name, label, value, kind = "line", options, rows = 3, maxLength, half }) => {
          const id = `${base}-${name}`;
          const bad = failed?.field === name;
          const wiring = {
            id,
            name,
            maxLength,
            defaultValue: value,
            className: inputClass,
            "aria-invalid": bad || undefined,
            "aria-describedby": bad ? `${id}-error` : undefined,
          };
          if (kind === "check") {
            return (
              <label key={name} className="flex min-h-11 items-center gap-3 text-base text-bright sm:col-span-2">
                <input type="checkbox" name={name} defaultChecked={value === "on"} className="size-5 accent-[#1d3d9c]" />
                {label}
              </label>
            );
          }
          return (
            <div key={name} className={half ? "" : "sm:col-span-2"}>
              <label htmlFor={id} className={labelClass}>
                {label}
              </label>
              {kind === "lines" ? (
                <textarea {...wiring} rows={rows} />
              ) : kind === "choice" ? (
                <select {...wiring}>
                  {options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  {...wiring}
                  type={kind === "date" ? "date" : "text"}
                  inputMode={kind === "money" ? "decimal" : undefined}
                  autoComplete="off"
                />
              )}
              {bad ? (
                <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-bright">
                  {failed?.error}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className={`${primary ? buttonPrimary : buttonGhost} min-h-11 px-5 text-sm font-semibold`}
        >
          {pending ? "Saving" : button}
        </button>
        {children}
        <p role="status" className="text-sm text-bright">
          {failed && !failed.field ? failed.error : state && "done" in state ? state.done : null}
        </p>
      </div>
    </form>
  );
}
