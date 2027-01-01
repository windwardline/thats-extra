import { AnswerStamp, VoidStamp } from "@/components/ticket";
import type { Shown } from "@/lib/extras/extras-shared";
import { formatMoney, formatWhen } from "@/lib/format";

export type OrderText = {
  title: string;
  scope: string;
  labor: string;
  material: string;
  schedule: string;
  cents: number | null;
};

/**
 * The change order as it prints. The office writes the top. The block about
 * who asked comes from the record and cannot be typed over.
 */
export function OrderDocument({
  company,
  gc,
  job,
  number,
  date,
  timeZone,
  order,
  record,
  voided,
}: {
  company: string;
  gc: string;
  job: string;
  number: number;
  date: string;
  timeZone: string;
  order: OrderText;
  record: Pick<Shown, "request" | "askedBy" | "loggedBy" | "loggedAt" | "correctedAt"> & {
    answer: { answer: "confirmed" | "disputed"; name: string; at: string; reason: string | null } | null;
  };
  /** Why the office took it back. */
  voided?: string | null;
}) {
  const parts = [
    ["Work", order.scope],
    ["Labor", order.labor],
    ["Material", order.material],
    ["Schedule", order.schedule],
  ].filter(([, text]) => text);
  return (
    <article className="sheet px-5 py-6 sm:px-10 sm:py-9">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b-2 border-bright pb-4">
        <div className="min-w-0">
          <p className="break-words font-display text-2xl font-bold leading-tight">{company}</p>
          <p className="text-base">Change order request {number}</p>
        </div>
        <p className="text-base">{date}</p>
      </header>
      {voided ? (
        <div className="mt-5">
          <VoidStamp reason={voided} />
        </div>
      ) : null}
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-base">
        <dt className="text-fog">To</dt>
        <dd className="break-words">{gc}</dd>
        <dt className="text-fog">Job</dt>
        <dd className="break-words">{job}</dd>
      </dl>
      <h2 className="mt-6 break-after-avoid break-words font-display text-2xl font-bold leading-tight">{order.title || <span className="text-fog">No title yet</span>}</h2>
      {parts.map(([label, text]) => (
        <section key={label} className="mt-4">
          <h3 className="break-after-avoid text-base font-semibold">{label}</h3>
          <p className="mt-0.5 max-w-prose whitespace-pre-line break-words text-base leading-relaxed">{text}</p>
        </section>
      ))}
      <p className="mt-5 flex break-inside-avoid flex-wrap items-baseline justify-between gap-3 border-y border-line py-3 text-base font-semibold">
        Amount requested
        <span className="font-display text-2xl font-bold tabular-nums">
          {order.cents === null ? "To be priced" : formatMoney(order.cents)}
        </span>
      </p>
      <section className="mt-6 break-inside-avoid">
        <h3 className="break-after-avoid text-base font-semibold">Who asked for this work</h3>
        <p className="mt-1 max-w-prose break-words text-base leading-relaxed">
          {record.loggedBy} wrote down this request from {record.askedBy} on {formatWhen(record.loggedAt, timeZone)}
          {record.correctedAt ? `. The office corrected it on ${formatWhen(record.correctedAt, timeZone)}. It now reads` : null}:
        </p>
        <blockquote className="mt-2 whitespace-pre-line break-words border-l-2 border-line pl-4 text-base font-medium text-pen">{record.request}</blockquote>
        <div className="mt-5">
          {record.answer ? (
            <>
              <AnswerStamp answer={record.answer.answer} name={record.answer.name} when={formatWhen(record.answer.at, timeZone)} />
              {record.answer.reason ? <p className="mt-3 break-words text-base">Their reason: {record.answer.reason}</p> : null}
              <p className="mt-3 max-w-prose text-sm leading-relaxed text-fog">
                Answered from the confirmation link, under the name they typed.{" "}
                {record.answer.answer === "confirmed"
                  ? "It confirms who asked for the work. It does not approve a price or change the contract."
                  : "They did not confirm this request."}
              </p>
            </>
          ) : (
            <p className="text-base">{record.askedBy} has not answered yet.</p>
          )}
        </div>
      </section>
      <div className="mt-8 break-inside-avoid">
        <p className="break-words text-sm">
          {company}, change order request {number}, {job}
        </p>
        <div className="mt-10 grid gap-8 sm:grid-cols-2">
          {[`For ${gc}`, "Date"].map((label) => (
            <p key={label} className="break-words border-t border-bright pt-1 text-sm text-fog">
              {label}
            </p>
          ))}
        </div>
      </div>
    </article>
  );
}
