import Link from "next/link";
import { StatusMark } from "@/components/ticket";
import type { Status } from "@/lib/extras/extras-shared";
import { nextStep, standing, type Work } from "@/lib/extras/next-step";
import { BILLING_LABELS, formatMoney } from "@/lib/format";

export type ListedExtra = Work & {
  id: string;
  number: number;
  request: string;
  job?: string;
  status: Status;
  submitted: number | null;
  approved: number | null;
  paid: number | null;
};

/** The one amount that matters now, and what it is. */
function money(e: ListedExtra): { amount: string; label: string } | null {
  const cents = e.paid ?? e.approved ?? e.submitted ?? e.priced;
  if (cents === null || e.status === "void") return null;
  return { amount: formatMoney(cents), label: e.billing ? BILLING_LABELS[e.billing] : "Priced" };
}

const row = "grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-4 -mx-2 px-2 py-3.5";

/** Extras as the office's pages list them, and as the demo ends. */
export function ExtraList({
  extras,
  now,
  linked,
  showJob,
}: {
  extras: ListedExtra[];
  now: Date;
  linked?: boolean;
  showJob?: boolean;
}) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {extras.map((extra) => {
        const step = nextStep(extra, now);
        const cents = money(extra);
        const body = (
          <>
            <span className="font-display text-lg font-semibold leading-snug tabular-nums text-numbering">
              {String(extra.number).padStart(4, "0")}
            </span>
            <span className="min-w-0">
              <span className={`block break-words text-base font-medium leading-snug text-bright ${extra.status === "void" ? "line-through" : ""}`}>
                {extra.request}
              </span>
              {showJob ? <span className="block break-words text-sm text-fog">{extra.job}</span> : null}
              <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
                <StatusMark status={extra.status} words={standing(extra, now)} />
                {step ? (
                  <span className={step.urgent ? "rounded-sm bg-amber-fill px-1.5 text-sm font-semibold text-on-amber" : "text-sm text-fog"}>
                    {step.words}
                  </span>
                ) : null}
              </span>
            </span>
            {cents ? (
              <span className="text-right">
                <span className="block font-display text-lg font-semibold leading-snug tabular-nums text-bright">{cents.amount}</span>
                <span className="block text-sm text-fog">{cents.label}</span>
              </span>
            ) : null}
          </>
        );
        return (
          <li key={extra.id}>
            {linked ? (
              <Link
                href={`/app/extras/${extra.id}`}
                className={`${row} transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber`}
              >
                {body}
              </Link>
            ) : (
              <div className={row}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function Totals({ submitted, approved, paid }: { submitted: number; approved: number; paid: number }) {
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-3">
      {Object.entries({ submitted, approved, paid }).map(([key, cents]) => (
        <div key={key}>
          <dt className="text-sm text-fog">{BILLING_LABELS[key as "submitted"]}</dt>
          <dd className="font-display text-2xl font-bold tabular-nums text-bright">{formatMoney(cents)}</dd>
        </div>
      ))}
    </dl>
  );
}
