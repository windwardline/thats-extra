"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { clearDraft, keptId, store, stored } from "@/components/phone-store";
import { buttonPrimary, inputClass, labelClass } from "@/components/ui";
import { useSave } from "@/components/use-save";
import { LIMITS, type ExtraInput } from "@/lib/extras/extras-shared";
import type { SendAnswer } from "@/lib/forms";

const NAME_KEY = "te-name";

/**
 * What the foreman fills in, standing up. What is typed stays on the phone
 * until it is saved, so a dropped signal or a closed tab loses nothing.
 */
export function LogExtraForm({
  action,
  button,
  draftKey,
  start,
  brief,
  onSaved,
}: {
  action: (data: FormData) => Promise<SendAnswer>;
  button: string;
  /** Where unsaved text waits. Left out where nothing should be kept. */
  draftKey?: string;
  start?: Partial<ExtraInput>;
  /** Leaves filled-in hours and material folded away. */
  brief?: boolean;
  onSaved: (answer: SendAnswer) => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const notes = useRef<HTMLDetailsElement>(null);
  async function send(data: FormData) {
    if (draftKey) data.set("id", keptId(draftKey, String(data.get("id"))));
    const answer = await action(data);
    if (draftKey && answer && "saved" in answer) clearDraft(draftKey);
    return answer;
  }
  const { state, pending, onSubmit } = useSave<SendAnswer>(send, (answer) => {
    if (draftKey) clearDraft(draftKey);
    onSaved(answer);
  });
  const failed = state && "error" in state ? state : null;

  useEffect(() => {
    if (!draftKey || !form.current) return;
    const fields = form.current.elements;
    const fill = (name: string, value: string) => {
      const field = fields.namedItem(name);
      if (field instanceof HTMLInputElement && field.type === "checkbox") field.checked = value === "on";
      else if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = value;
    };
    for (const [name, value] of new URLSearchParams(stored(draftKey))) {
      fill(name, value);
      if (notes.current && (name === "labor" || name === "material")) notes.current.open = true;
    }
    const name = fields.namedItem("loggedBy");
    if (name instanceof HTMLInputElement && !name.value) name.value = stored(NAME_KEY);
  }, [draftKey]);

  function keep() {
    if (!draftKey || !form.current) return;
    const data = new FormData(form.current);
    const typed = [...data].filter((pair): pair is [string, string] => typeof pair[1] === "string" && pair[1] !== "");
    store(draftKey, new URLSearchParams(typed).toString());
    store(NAME_KEY, String(data.get("loggedBy") ?? ""));
  }

  const wiring = (name: string) => ({
    id: `log-${name}`,
    name,
    className: inputClass,
    "aria-invalid": failed?.field === name || undefined,
    "aria-describedby": failed?.field === name ? `log-${name}-error` : undefined,
  });
  const field = (name: string, label: ReactNode, control: ReactNode) => (
    <div>
      <label htmlFor={`log-${name}`} className={labelClass}>
        {label}
      </label>
      {control}
      {failed?.field === name ? (
        <p id={`log-${name}-error`} className="mt-1.5 text-sm font-medium text-bright">
          {failed.error}
        </p>
      ) : null}
    </div>
  );

  return (
    <form ref={form} onSubmit={onSubmit} onChange={keep} method="post" noValidate className="space-y-4">
      {field(
        "request",
        "What did they ask you to do?",
        <textarea {...wiring("request")} rows={3} maxLength={LIMITS.request} defaultValue={start?.request} />,
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("askedBy", "Who asked?", <input {...wiring("askedBy")} maxLength={120} autoComplete="off" defaultValue={start?.askedBy} />)}
        {field("loggedBy", "Your name", <input {...wiring("loggedBy")} maxLength={120} autoComplete="name" defaultValue={start?.loggedBy} />)}
      </div>
      {field("location", "Where on the job? (optional)", <input {...wiring("location")} maxLength={LIMITS.location} autoComplete="off" defaultValue={start?.location} />)}
      <details ref={notes} open={!brief && !!(start?.labor || start?.material)}>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-bright underline underline-offset-4">
          {brief ? "Hours and material" : "Add hours and material"}
        </summary>
        <p className="mb-3 text-sm text-bright">For your office, to price it. The page you send to confirm doesn’t show this.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("labor", "Crew and hours (optional)", <input {...wiring("labor")} maxLength={LIMITS.labor} autoComplete="off" defaultValue={start?.labor} />)}
          {field("material", "Material (optional)", <input {...wiring("material")} maxLength={LIMITS.material} autoComplete="off" defaultValue={start?.material} />)}
        </div>
      </details>
      <label className="flex min-h-11 items-center gap-3 text-base text-bright">
        <input type="checkbox" name="started" defaultChecked={start?.started} className="size-5 accent-[#1d3d9c]" />
        We already started this work
      </label>
      <button type="submit" disabled={pending} className={`${buttonPrimary} min-h-12 w-full px-5 text-base font-semibold`}>
        {pending ? "Saving" : button}
      </button>
      <p role="status" className="text-sm leading-relaxed text-bright">
        {failed && !failed.field ? failed.error : null}
      </p>
    </form>
  );
}
