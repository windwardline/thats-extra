"use client";

import { useEffect, useRef, useState } from "react";
import { OrderDocument, type OrderText } from "@/components/order-document";
import { OrderForm } from "@/components/order-form";
import { store, stored } from "@/components/phone-store";
import { PrintButton } from "@/components/print-button";
import type { Draft } from "@/lib/draft";
import type { FormState } from "@/lib/forms";
import { readDollars } from "@/lib/money";

type Typed = Record<"title" | "scope" | "labor" | "material" | "schedule" | "amount", string>;

const NAMES = ["title", "scope", "labor", "material", "schedule", "amount"] as const;

const toOrder = ({ amount, ...text }: Typed): OrderText => ({ ...text, cents: readDollars(amount) });
const same = (a: Typed, b: Typed) => NAMES.every((name) => a[name].trim() === b[name].trim());

/**
 * The change order, written on one side and shown as it prints on the other.
 * What is typed waits in this tab until it is saved.
 */
export function OrderDesk({
  draftKey,
  start,
  isSaved,
  stale,
  limits,
  save,
  draft,
  notice,
  document: about,
}: {
  draftKey: string;
  start: Typed;
  /** Whether `start` is a saved change order, or a blank one. */
  isSaved: boolean;
  /** The request moved on since it was saved, so it has to be saved again before it prints. */
  stale: boolean;
  limits: Record<Exclude<keyof Typed, "amount">, number>;
  save: (data: FormData) => Promise<FormState>;
  draft: () => Promise<Draft | { error: string }>;
  notice: string | null;
  document: Omit<Parameters<typeof OrderDocument>[0], "order">;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState(start);
  const [saved, setSaved] = useState(isSaved ? start : null);
  const unsaved = !saved || !same(typed, saved);

  const field = (name: string) =>
    box.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`) ?? null;
  const read = () => Object.fromEntries(NAMES.map((name) => [name, field(name)?.value ?? ""])) as Typed;

  function sync() {
    const next = read();
    setTyped(next);
    store(draftKey, new URLSearchParams(next).toString(), "tab");
  }

  useEffect(() => {
    const kept = new URLSearchParams(stored(draftKey, "tab"));
    if (![...kept].length) return;
    for (const [name, value] of kept) {
      const target = box.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`);
      if (target) target.value = value;
    }
    box.current?.dispatchEvent(new Event("input", { bubbles: true }));
  }, [draftKey]);

  async function keep(data: FormData): Promise<FormState> {
    const sent = read();
    const answer = await save(data);
    if (answer && "done" in answer) {
      setSaved(sent);
      if (same(read(), sent)) store(draftKey, null, "tab");
    }
    return answer;
  }

  return (
    <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[22rem_minmax(0,1fr)] print:block">
      <div ref={box} onInput={sync} className="print-hidden max-w-2xl">
        {notice ? <p className="mb-5 text-base leading-relaxed text-bright">{notice}</p> : null}
        <OrderForm
          save={keep}
          draft={draft}
          onFilled={sync}
          fields={[
            { name: "title", label: "Title", value: start.title, maxLength: limits.title },
            { name: "scope", label: "Work", kind: "lines", rows: 5, value: start.scope, maxLength: limits.scope },
            { name: "labor", label: "Labor", kind: "lines", rows: 2, value: start.labor, maxLength: limits.labor },
            { name: "material", label: "Material", kind: "lines", rows: 2, value: start.material, maxLength: limits.material },
            { name: "schedule", label: "Schedule (optional)", kind: "lines", rows: 2, value: start.schedule, maxLength: limits.schedule },
            { name: "amount", label: "Amount (leave empty if it isn’t priced)", kind: "money", value: start.amount, maxLength: 20 },
          ]}
        />
      </div>
      <div className="min-w-0 max-w-3xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-bright">{unsaved ? "Not saved yet" : null}</p>
          <PrintButton disabled={unsaved || stale} />
        </div>
        <OrderDocument {...about} order={toOrder(typed)} />
      </div>
    </div>
  );
}
