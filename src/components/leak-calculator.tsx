"use client";

import { useState } from "react";
import { inputClass } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { readDollars } from "@/lib/money";

const FIELDS = [
  { name: "count", label: "Extras a month that never get billed", start: "3" },
  { name: "hours", label: "Hours in each", start: "6" },
  { name: "rate", label: "Your labor rate, per hour", start: "85" },
  { name: "material", label: "Material in each, in dollars", start: "120" },
] as const;

/** Multiplication on the visitor's own numbers. It promises nothing. */
export function LeakCalculator() {
  const [values, setValues] = useState<Record<string, string>>(Object.fromEntries(FIELDS.map((f) => [f.name, f.start])));
  const read = (name: string) => (readDollars(values[name] || "0") ?? NaN) / 100;
  const month = read("count") * (read("hours") * read("rate") + read("material"));
  const known = Number.isFinite(month);
  return (
    <div className="grid items-end gap-x-12 gap-y-8 lg:grid-cols-[26rem_1fr]">
      <div className="space-y-3">
        {FIELDS.map(({ name, label }) => (
          <div key={name} className="grid grid-cols-[1fr_6rem] items-center gap-4">
            <label htmlFor={`leak-${name}`} className="text-base text-bright">
              {label}
            </label>
            <input
              id={`leak-${name}`}
              inputMode="decimal"
              maxLength={7}
              value={values[name]}
              onChange={(e) => setValues({ ...values, [name]: e.target.value })}
              className={`${inputClass} text-right tabular-nums`}
            />
          </div>
        ))}
      </div>
      <p role="status" className="text-lg text-bright">
        {known ? (
          <>
            <span className="block break-words font-display text-6xl font-bold leading-none tabular-nums sm:text-8xl">
              {formatMoney(Math.round(month * 12) * 100)}
            </span>
            <span className="mt-3 block">
              a year, or {formatMoney(Math.round(month) * 100)} a month. That’s work you did and paid for.
            </span>
          </>
        ) : (
          "Use plain numbers, like 6 or 85.50."
        )}
      </p>
    </div>
  );
}
