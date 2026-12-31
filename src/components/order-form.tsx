"use client";

import { useRef, useState, useTransition } from "react";
import { RecordForm, type Field } from "@/components/record-form";
import { buttonGhost } from "@/components/ui";
import { saveOnce } from "@/components/use-save";
import type { Draft } from "@/lib/draft";
import type { FormState } from "@/lib/forms";

/** The part of a change order the office writes, with help on the wording. */
export function OrderForm({
  save,
  draft,
  fields,
}: {
  save: (data: FormData) => Promise<FormState>;
  draft: () => Promise<Draft | { error: string }>;
  fields: Field[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const field = (name: string) =>
    box.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`) ?? null;

  function write() {
    start(async () => {
      const result = await saveOnce(draft);
      if ("error" in result) return setNote(result.error);
      for (const name of ["title", "scope"] as const) {
        const target = field(name);
        if (target) target.value = result[name];
      }
      setNote(result.source === "ai" ? "Written by AI from this extra. Read it before you save." : "Filled in from this extra, word for word.");
    });
  }

  return (
    <div ref={box}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button type="button" disabled={pending} onClick={write} className={`${buttonGhost} min-h-11 px-4 text-sm font-semibold`}>
          {pending ? "Writing" : "Draft the title and work for me"}
        </button>
        <p role="status" className="text-sm text-bright">
          {note}
        </p>
      </div>
      <RecordForm action={save} fields={fields} button="Save the change order" primary keep />
    </div>
  );
}
