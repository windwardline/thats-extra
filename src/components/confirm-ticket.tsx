"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { AnswerStamp, Sheet, TicketHead, Written } from "@/components/ticket";
import { buttonGhost, buttonPrimary, inputClass, labelClass } from "@/components/ui";
import { saveOnce } from "@/components/use-save";
import { LIMITS, type Shown } from "@/lib/extras/extras-shared";
import { firstName, formatWhen } from "@/lib/format";

export type AnswerGiven = { answer: "confirmed" | "disputed"; name: string; at: string; reason: string | null };
export type GiveAnswer = (input: { answer: "confirmed" | "disputed"; name: string; reason: string }) => Promise<
  { receipt: AnswerGiven } | { error: string; field?: string }
>;

const big = "min-h-14 w-full px-5 text-lg font-semibold";

/** The one page a superintendent sees. A name, one of two buttons, no account. */
export function ConfirmTicket({
  shown,
  receipt: given,
  onAnswer,
  onOpened,
  heading = "h1",
  demo = false,
  next,
}: {
  shown: Shown;
  receipt?: AnswerGiven;
  onAnswer: GiveAnswer;
  onOpened?: () => void;
  heading?: "h1" | "h2";
  /** On the demo page, where no answer is kept. */
  demo?: boolean;
  /** What follows the answer. */
  next?: ReactNode;
}) {
  const [receipt, setReceipt] = useState(given);
  const [disputing, setDisputing] = useState(false);
  const [problem, setProblem] = useState<{ error: string; field?: string } | null>(null);
  const [pending, start] = useTransition();
  const name = useRef<HTMLInputElement>(null);
  const reason = useRef<HTMLTextAreaElement>(null);
  const doubt = useRef<HTMLButtonElement>(null);
  const wasDisputing = useRef(false);
  const [why, setWhy] = useState("");
  const answered = useRef<HTMLDivElement>(null);
  const opened = useRef(onOpened);

  useEffect(() => {
    opened.current?.();
  }, []);
  useEffect(() => {
    if (disputing) reason.current?.focus();
    else if (wasDisputing.current) doubt.current?.focus();
    wasDisputing.current = disputing;
  }, [disputing]);
  useEffect(() => {
    if (receipt && !given) answered.current?.focus();
  }, [receipt, given]);

  function give(answer: "confirmed" | "disputed") {
    start(async () => {
      const input = { answer, name: name.current?.value ?? "", reason: answer === "disputed" ? why : "" };
      const result = await saveOnce(() => onAnswer(input));
      if ("receipt" in result) return setReceipt(result.receipt);
      setProblem(result);
      const field = "field" in result ? result.field : undefined;
      (field === "reason" ? reason : field === "name" ? name : null)?.current?.focus();
    });
  }

  return (
    <Sheet copy="gc">
      <TicketHead company={shown.company} job={shown.job} number={shown.number} as={heading} />
      <dl className="mt-3 space-y-2.5">
        <Written label="Extra work requested" large>
          {shown.request}
        </Written>
        <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
          <Written label="Asked for by">{shown.askedBy}</Written>
          {shown.location ? <Written label="Where">{shown.location}</Written> : null}
          <Written label="Written down by">
            {shown.loggedBy}, {formatWhen(shown.loggedAt, shown.timeZone)}
            {shown.correctedAt ? `. Corrected by the office, ${formatWhen(shown.correctedAt, shown.timeZone)}` : null}
          </Written>
          <Written label="Work started?">{shown.started ? "Yes" : "Not yet"}</Written>
        </div>
      </dl>

      {receipt ? (
        <div ref={answered} tabIndex={-1} role="status" className="mt-6 outline-none">
          <AnswerStamp answer={receipt.answer} name={receipt.name} when={formatWhen(receipt.at, shown.timeZone)} lands={!given} />
          {receipt.reason ? (
            <dl className="mt-4">
              <Written label="What’s not right">{receipt.reason}</Written>
            </dl>
          ) : null}
          <p className="mt-5 text-sm leading-relaxed text-bright">
            {demo
              ? "On a real job, this answer is kept with the time and where it came from."
              : `Your answer is recorded${receipt.answer === "disputed" ? `, and ${shown.company} will see it` : ""}. You can come back to this page to read it until the link expires.`}
          </p>
          {next}
        </div>
      ) : (
        <form className="mt-5" noValidate onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="answer-name" className={labelClass}>
            Your name
          </label>
          <input
            ref={name}
            id="answer-name"
            maxLength={120}
            autoComplete="name"
            aria-invalid={problem?.field === "name" || undefined}
            aria-describedby="answer-problem"
            className={inputClass}
          />
          {disputing ? (
            <div className="mt-4">
              <label htmlFor="answer-reason" className={labelClass}>
                What’s not right?
              </label>
              <textarea
                ref={reason}
                id="answer-reason"
                rows={3}
                value={why}
                onChange={(e) => setWhy(e.target.value)}
                maxLength={LIMITS.reason}
                aria-invalid={problem?.field === "reason" || undefined}
                aria-describedby="answer-problem"
                className={inputClass}
              />
            </div>
          ) : null}
          <p id="answer-problem" role="alert" className="mt-2 text-sm font-medium text-bright empty:hidden">
            {pending ? null : problem?.error}
          </p>
          {disputing ? null : <p className="mt-4 text-sm leading-relaxed text-bright">{shown.statement}</p>}
          <div className="mt-3 space-y-2.5">
            {disputing ? (
              <>
                <button type="button" disabled={pending} onClick={() => give("disputed")} className={`${buttonPrimary} ${big}`}>
                  {pending ? "Sending" : "Send this answer"}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setProblem(null);
                    setDisputing(false);
                  }}
                  className={`${buttonGhost} ${big}`}
                >
                  Back
                </button>
              </>
            ) : (
              <>
                <button type="button" disabled={pending} onClick={() => give("confirmed")} className={`${buttonPrimary} ${big}`}>
                  {pending ? "Sending" : "Yes, I asked for this"}
                </button>
                <button
                  ref={doubt}
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setProblem(null);
                    setDisputing(true);
                  }}
                  className={`${buttonGhost} ${big}`}
                >
                  That’s not right
                </button>
              </>
            )}
          </div>
          {demo ? null : <p className="mt-4 text-sm leading-relaxed text-bright">
            We keep your answer with the time, your network address and your browser type.{" "}
            <Link href="/privacy" className="underline underline-offset-2">
              What we keep
            </Link>
          </p>}
        </form>
      )}
    </Sheet>
  );
}

/** Shown on the phone that sent the link, so the wrong person can't answer. */
export function WrongPhone({ askedBy }: { askedBy: string }) {
  return (
    <p className="mt-5 text-base leading-relaxed text-bright">
      This phone sent the link, so it can’t answer it. {firstName(askedBy)} needs to open it on their own phone.
    </p>
  );
}
