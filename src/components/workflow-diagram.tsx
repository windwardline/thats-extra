export type WorkflowStep = {
  label: string;
  detail?: string;
  /** Marks the payoff node — rendered in amber. */
  accent?: boolean;
};

/**
 * Schematic-style workflow diagram — thin connector lines, square node
 * markers, mono labels, like a single-line diagram on a drawing set.
 */
export function WorkflowDiagram({ steps }: { steps: WorkflowStep[] }) {
  return (
    <ol>
      {steps.map((step, i) => (
        <li key={step.label} className="flex gap-4">
          <div className="flex flex-col items-center">
            <span
              aria-hidden
              className={`mt-1 size-2.5 shrink-0 rotate-45 ${
                step.accent ? "bg-amber-fill" : "border border-fog bg-surface"
              }`}
            />
            {i < steps.length - 1 ? (
              <span aria-hidden className="w-px flex-1 bg-line" />
            ) : null}
          </div>
          <div className={i < steps.length - 1 ? "pb-6" : ""}>
            <p
              className={`font-utility text-xs uppercase tracking-wider ${
                step.accent ? "text-amber" : "text-bright"
              }`}
            >
              {step.label}
            </p>
            {step.detail ? (
              <p className="mt-1 text-sm leading-relaxed text-fog">{step.detail}</p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
