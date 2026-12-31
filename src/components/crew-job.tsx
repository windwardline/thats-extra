"use client";

import { useState, useTransition } from "react";
import { LogExtraForm } from "@/components/log-extra-form";
import { SendPanel } from "@/components/send-panel";
import { Sheet, StatusMark } from "@/components/ticket";
import { buttonPrimary } from "@/components/ui";
import { saveOnce } from "@/components/use-save";
import type { Status } from "@/lib/extras/extras-shared";
import { LOST_LINK, type SendAnswer } from "@/lib/forms";
import { firstName, formatWhen } from "@/lib/format";

export type CrewExtra = {
  id: string;
  number: number;
  request: string;
  askedBy: string;
  status: Status;
  answeredName: string | null;
  answeredAt: string | null;
  reason: string | null;
  expired: boolean;
  opened: boolean;
};
type Ready = Extract<NonNullable<SendAnswer>, { sent: unknown }>["sent"] & { again: boolean };

/** A job as its crew sees it: log an extra, get the answer, see what's open. */
export function CrewJob({
  job,
  extras,
  log,
  resend,
}: {
  job: { id: string; name: string; company: string; timeZone: string };
  extras: CrewExtra[];
  log: (form: FormData) => Promise<SendAnswer>;
  resend: (extraId: string, name: string) => Promise<SendAnswer>;
}) {
  const [ready, setReady] = useState<Ready | null>(null);
  const [writing, setWriting] = useState(extras.length === 0);
  const [problem, setProblem] = useState<{ id: string; error: string } | null>(null);
  const [pending, start] = useTransition();

  const show = (answer: SendAnswer, resent = false) => {
    if (answer && "sent" in answer) {
      setReady({ ...answer.sent, again: resent });
      setWriting(false);
      window.scrollTo({ top: 0 });
    }
  };
  const again = (extra: CrewExtra) =>
    start(async () => {
      let name = "Crew";
      try {
        name = localStorage.getItem("te-name") || name;
      } catch {
        // Private browsing can refuse. The history then says "Crew".
      }
      const answer = await saveOnce(() => resend(extra.id, name), extra.status === "waiting" ? LOST_LINK : undefined);
      setProblem(answer && "error" in answer ? { id: extra.id, error: answer.error } : null);
      show(answer, extra.status === "waiting");
    });

  return (
    <>
      <p className="text-sm text-fog">{job.company}</p>
      <h1 className="break-words font-display text-3xl font-bold leading-tight text-bright">{job.name}</h1>
      <div className="mt-5">
        {ready ? (
          <SendPanel key={ready.link} {...ready} onDone={() => setReady(null)} />
        ) : writing ? (
          <Sheet copy="field">
            <h2 className="mb-3 font-display text-2xl font-bold leading-tight text-bright">Log an extra</h2>
            <LogExtraForm
              action={log}
              button="Save and get the link"
              draftKey={`te-draft-${job.id}`}
              onSaved={(answer) => show(answer)}
            />
          </Sheet>
        ) : (
          <button type="button" onClick={() => setWriting(true)} className={`${buttonPrimary} min-h-14 w-full px-5 text-lg font-semibold`}>
            Log an extra
          </button>
        )}
      </div>
      {extras.length ? (
        <section className="mt-8">
          <h2 className="font-display text-xl font-bold text-bright">Extras on this job</h2>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {extras.map((extra) => (
              <li key={extra.id} className="py-3">
                <p className="break-words text-base font-medium leading-snug text-bright">{extra.request}</p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
                  <StatusMark status={extra.status}>
                    {extra.answeredName && extra.answeredAt
                      ? ` by ${extra.answeredName}, ${formatWhen(extra.answeredAt, job.timeZone)}`
                      : extra.status === "waiting"
                        ? extra.expired
                          ? ": the link ran out"
                          : ` on ${firstName(extra.askedBy)}${extra.opened ? ", who has opened it" : ""}`
                        : null}
                  </StatusMark>
                  {extra.status === "waiting" || extra.status === "not_sent" ? (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => again(extra)}
                      aria-label={`${extra.status === "waiting" ? "Send again" : "Get the link"}: ${extra.request.slice(0, 60)}`}
                      className="min-h-11 text-base font-semibold text-bright underline underline-offset-4"
                    >
                      {extra.status === "waiting" ? "Send again" : "Get the link"}
                    </button>
                  ) : null}
                </div>
                {extra.reason ? <p className="mt-1 break-words text-sm text-bright">They said: {extra.reason}</p> : null}
                <p role="status" className="text-sm text-bright">
                  {problem?.id === extra.id ? problem.error : null}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
