import type { ReactNode } from "react";
import type { Status } from "@/lib/extras/extras-shared";
import { STATUS_LABELS } from "@/lib/format";

export type Copy = "office" | "gc" | "field";
const PAPER: Record<Copy, string> = { office: "", gc: "sheet-canary", field: "sheet-pink" };

/** One copy of a ticket. The paper says whose it is. */
export function Sheet({
  copy = "office",
  className = "",
  children,
}: {
  copy?: Copy;
  className?: string;
  children: ReactNode;
}) {
  return <div className={`sheet sheet-pad ${PAPER[copy]} px-4 pb-5 pt-7 sm:px-6 sm:pb-6 sm:pt-8 ${className}`}>{children}</div>;
}

/** The printed heading: whose ticket, which job, and its number. */
export function TicketHead({
  company,
  job,
  number,
  as: Heading = "p",
}: {
  company: string;
  job: string;
  number?: number;
  as?: "p" | "h1" | "h2";
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b-2 border-bright pb-3">
      <div className="min-w-0">
        <Heading className="break-words font-display text-xl font-bold leading-tight text-bright">{company}</Heading>
        <p className="break-words text-sm text-fog">{job}</p>
      </div>
      {number ? (
        <p className="shrink-0 font-display text-xl font-semibold leading-tight text-numbering">
          <span className="sr-only">Extra number </span>
          {String(number).padStart(4, "0")}
        </p>
      ) : null}
    </div>
  );
}

/** A printed label, and in pen what someone wrote on the line. */
export function Written({
  label,
  children,
  large,
  struck,
  className = "",
}: {
  label: string;
  children: ReactNode;
  large?: boolean;
  struck?: boolean;
  className?: string;
}) {
  return (
    <div className={`border-b border-line pb-1.5 ${className}`}>
      <dt className="text-xs text-fog">{label}</dt>
      <dd className={`whitespace-pre-line break-words font-medium text-pen ${large ? "text-lg leading-snug" : "text-base leading-snug"} ${struck ? "line-through" : ""}`}>
        {children}
      </dd>
    </div>
  );
}

/** The GC's answer, across the ticket. */
export function AnswerStamp({
  answer,
  name,
  when,
  lands,
}: {
  answer: "confirmed" | "disputed";
  name: string;
  when: string;
  lands?: boolean;
}) {
  return (
    <p className={`stamp ${answer === "disputed" ? "stamp-no" : ""} ${lands ? "stamp-lands" : ""}`}>
      <span className="block text-xl font-bold">{answer === "disputed" ? "Disputed by" : "Confirmed by"}</span>
      <span className="block break-words text-base font-semibold">{name}</span>
      <span className="block text-sm font-semibold">{when}</span>
    </p>
  );
}

/** Across a ticket the office took back. */
export function VoidStamp({ reason }: { reason: string | null }) {
  return (
    <div>
      <p className="stamp stamp-no text-2xl font-bold">Void</p>
      {reason ? <p className="mt-3 break-words text-base">Why: {reason}</p> : null}
    </div>
  );
}

const MARK: Record<Status, string> = {
  not_sent: "border-2 border-fog",
  waiting: "bg-amber-fill",
  confirmed: "bg-pen",
  disputed: "bg-numbering",
  void: "border-2 border-line",
};

/** A colored square and where it stands: `words`, or the status by name. */
export function StatusMark({ status, words, children }: { status: Status; words?: string; children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-medium text-bright">
      <span className={`size-2.5 shrink-0 rounded-[2px] ${MARK[status]}`} aria-hidden />
      <span>
        {words ?? STATUS_LABELS[status]}
        {children}
      </span>
    </span>
  );
}
