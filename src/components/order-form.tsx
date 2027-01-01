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
  onFilled,
}: {
  save: (data: FormData) => Promise<FormState>;
  draft: () => Promise<Draft | { error: string }>;
  fields: Field[];
  /** The draft was put in the form, which fires no event of its own. */
  onFilled: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const field = (name: string) =>
    box.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`) ?? null;

  const typed = () => [field("title")?.value ?? "", field("scope")?.value ?? ""].join("\n").trim();

  function write() {
    setAsking(false);
    setNote(null);
    const before = typed();
    start(async () => {
      const result = await saveOnce(draft);
      if ("error" in result) return setNote(result.error);
      if (typed() !== before) return setNote("You kept writing, so we left your words alone.");
      for (const name of ["title", "scope"] as const) {
        const target = field(name);
        if (target) target.value = result[name];
      }
      onFilled();
      setNote(result.source === "ai" ? "Written by AI from this extra. Read it before you save." : "Filled in from this extra, word for word.");
    });
  }

  const button = `${buttonGhost} min-h-11 px-4 text-sm font-semibold`;

  return (
    <div ref={box}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {asking ? (
          <>
            <p className="w-full text-sm text-bright">This replaces the title and work you have now.</p>
            <button type="button" autoFocus onClick={write} className={button}>
              Replace them
            </button>
            <button type="button" onClick={() => setAsking(false)} className={button}>
              Keep mine
            </button>
          </>
        ) : (
          <button type="button" disabled={pending} onClick={() => (typed() ? setAsking(true) : write())} className={button}>
            {pending ? "Writing" : "Draft the title and work for me"}
          </button>
        )}
        <p role="status" className="text-sm text-bright">
          {note}
        </p>
      </div>
      <RecordForm action={save} fields={fields} button="Save the change order" primary keep />
    </div>
  );
}
