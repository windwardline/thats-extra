"use client";

import { useEffect, useRef, useState } from "react";
import { ClipboardList } from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { buttonGhost, buttonPrimary } from "@/components/ui";
import {
  CHANGE_TYPES,
  FIELD_LIMITS,
  TRADES,
  URGENCIES,
  fieldReportSchema,
  type FieldReport,
  type GenerateResponse,
} from "@/lib/schema";
import { MIDTOWN_SCENARIO } from "@/lib/sample-scenario";
import { SampleOutput } from "@/components/sample-output";

type FormValues = Record<keyof FieldReport, string>;

const EMPTY: FormValues = {
  companyName: "",
  projectName: "",
  submittedBy: "",
  requestedBy: "",
  requestedOn: "",
  trade: "Electrical",
  changeType: CHANGE_TYPES[0],
  description: "",
  laborImpact: "",
  materialImpact: "",
  scheduleImpact: "",
  urgency: "Medium",
  requestedNextStep: "",
  pmEmail: "",
};

const inputClass =
  "w-full rounded-md border border-line bg-ink px-3 py-2 text-base sm:text-sm text-bright placeholder:text-fog/60 scroll-mt-32 focus:border-amber focus:outline-none aria-invalid:border-amber";

function Field({
  id,
  label,
  error,
  children,
}: {
  id: keyof FieldReport;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block font-utility text-xs uppercase tracking-wider text-fog"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-amber">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function DemoForm({ initialSample }: { initialSample: boolean }) {
  const [values, setValues] = useState<FormValues>(
    initialSample ? { ...MIDTOWN_SCENARIO } : EMPTY,
  );
  const [errors, setErrors] = useState<Partial<FormValues>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [attempt, setAttempt] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result && resultRef.current) {
      resultRef.current.focus({ preventScroll: true });
      resultRef.current.scrollIntoView({ block: "start" });
    }
  }, [result]);

  // On a phone the missing field is usually off screen, so go to it.
  useEffect(() => {
    if (attempt > 0) {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [attempt]);

  function set(key: keyof FieldReport, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  /** Everything a field's control shares: name, value, limit and error wiring. */
  function control(key: keyof FieldReport, height = "") {
    return {
      id: key,
      className: `${inputClass} ${height}`.trim(),
      maxLength: key in FIELD_LIMITS ? FIELD_LIMITS[key as keyof typeof FIELD_LIMITS] : undefined,
      value: values[key],
      "aria-invalid": errors[key] ? true : undefined,
      "aria-describedby": errors[key] ? `${key}-error` : undefined,
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
      ) => set(key, e.target.value),
    };
  }

  function loadSample() {
    setValues({ ...MIDTOWN_SCENARIO });
    setErrors({});
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = fieldReportSchema.safeParse(values);
    if (!parsed.success) {
      const next: Partial<FormValues> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof FormValues;
        next[key] ??= issue.message;
      }
      setErrors(next);
      setAttempt((n) => n + 1);
      return;
    }

    setLoading(true);
    setResult(null);
    setSubmitError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        // Surface the server's structured error when it sent one.
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `The server responded with status ${res.status}.`);
      }
      setResult((await res.json()) as GenerateResponse);
    } catch (err) {
      console.error("demo: generate request failed:", err);
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : "Something went wrong reaching the server. Try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-10">
      <form ref={formRef} onSubmit={submit} noValidate className="print-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-bright">Field Report</h2>
          <button
            type="button"
            onClick={loadSample}
            className={`${buttonGhost} px-3 py-1.5 text-sm`}
          >
            <ClipboardList className="size-4" aria-hidden />
            Load sample scenario
          </button>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <Field id="companyName" label="Company Name" error={errors.companyName}>
            <input
              {...control("companyName")}
              placeholder="Windward Electric Co."
            />
          </Field>
          <Field id="projectName" label="Project Name" error={errors.projectName}>
            <input
              {...control("projectName")}
              placeholder="Midtown Office Renovation"
            />
          </Field>
          <Field id="submittedBy" label="Submitted By" error={errors.submittedBy}>
            <input
              {...control("submittedBy")}
              placeholder="Name, role"
            />
          </Field>
          <Field id="requestedBy" label="Who Asked for It" error={errors.requestedBy}>
            <input {...control("requestedBy")} placeholder="Name, role, company" />
          </Field>
          <Field id="requestedOn" label="Date They Asked (optional)" error={errors.requestedOn}>
            <input type="date" {...control("requestedOn")} />
          </Field>
          <Field id="pmEmail" label="Project Manager Email (optional)" error={errors.pmEmail}>
            <input
              type="email"
              {...control("pmEmail")}
              placeholder="pm@yourcompany.com"
            />
          </Field>
          <Field id="trade" label="Trade" error={errors.trade}>
            <select
              {...control("trade")}
            >
              {TRADES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field id="changeType" label="Change Type" error={errors.changeType}>
            <select
              {...control("changeType")}
            >
              {CHANGE_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-5 space-y-5">
          <Field id="description" label="Description of Changed Condition" error={errors.description}>
            <textarea
              {...control("description", "min-h-24")}
              placeholder="What changed, and which drawings it affects."
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-3">
            <Field id="laborImpact" label="Labor Impact" error={errors.laborImpact}>
              <textarea
                {...control("laborImpact", "min-h-20")}
                placeholder="Crew size and hours."
              />
            </Field>
            <Field id="materialImpact" label="Material Impact" error={errors.materialImpact}>
              <textarea
                {...control("materialImpact", "min-h-20")}
                placeholder="Material, equipment, rentals."
              />
            </Field>
            <Field id="scheduleImpact" label="Schedule Impact" error={errors.scheduleImpact}>
              <textarea
                {...control("scheduleImpact", "min-h-20")}
                placeholder="Days added, sequencing holds."
              />
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="urgency" label="Urgency" error={errors.urgency}>
              <select
                {...control("urgency")}
              >
                {URGENCIES.map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </Field>
            <Field id="requestedNextStep" label="Requested Next Step" error={errors.requestedNextStep}>
              <input
                {...control("requestedNextStep")}
                placeholder="Issue change order before close-in."
              />
            </Field>
          </div>
        </div>

        <p className="mt-6 text-xs leading-relaxed text-fog">
          This demo sends no email. Your report goes to Groq, an AI provider, for drafting, so use
          example details rather than real project or customer information.
        </p>
        <button
          type="submit"
          disabled={loading}
          className={`${buttonPrimary} mt-4 px-6 py-3 text-sm font-semibold disabled:opacity-60`}
        >
          {loading ? "Drafting your change request…" : "Generate Change Request"}
        </button>
        {submitError ? (
          <p role="alert" className="mt-3 text-sm text-amber">
            {submitError}
          </p>
        ) : null}
      </form>

      {loading ? (
        <div
          role="status"
          aria-live="polite"
          className="print-hidden animate-pulse rounded-lg border border-line bg-surface p-6"
        >
          <p className="font-utility text-xs uppercase tracking-[0.2em] text-amber">
            Drafting your change request…
          </p>
          <div className="mt-4 space-y-3">
            <div className="h-3 w-3/4 rounded bg-line" />
            <div className="h-3 w-full rounded bg-line" />
            <div className="h-3 w-5/6 rounded bg-line" />
          </div>
        </div>
      ) : null}

      {result ? (
        <div
          ref={resultRef}
          tabIndex={-1}
          role="region"
          aria-label="Your change request"
          className="scroll-mt-24 focus:outline-none"
        >
          <div className="print-hidden mb-4 flex flex-wrap items-center justify-between gap-3">
            {result.limited ? (
              <p className="text-sm text-fog">
                Live AI is limited to a few drafts per visitor. This one comes from the built-in
                sample generator.
              </p>
            ) : (
              <span />
            )}
            <PrintButton />
          </div>
          <SampleOutput pkg={result.pkg} source={result.source} />
        </div>
      ) : null}
    </div>
  );
}
