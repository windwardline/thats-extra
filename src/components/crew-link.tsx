"use client";

import { useRef, useState, useTransition } from "react";
import { CopyButton } from "@/components/copy-button";
import { Qr } from "@/components/qr";
import { buttonGhost, buttonPrimary } from "@/components/ui";
import { saveOnce } from "@/components/use-save";
import { LOST_LINK, type FormState } from "@/lib/forms";

/** Makes a job's crew link. It is shown once, because only a fingerprint is kept. */
export function CrewLink({ make, since }: { make: () => Promise<FormState>; since: string | null }) {
  const [answer, setAnswer] = useState<FormState>(null);
  const [pending, start] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const link = answer && "done" in answer ? answer.copy : null;
  const run = () =>
    start(async () => {
      setAnswer(await saveOnce(make, since ? LOST_LINK : undefined));
      dialog.current?.close();
    });
  const button = "min-h-11 px-4 text-sm font-semibold";

  return (
    <section className="rounded border border-line bg-surface p-4 sm:p-5">
      <h2 className="font-display text-xl font-bold text-bright">Crew link</h2>
      {link ? (
        <div role="status" className="mt-2 grid gap-4 sm:grid-cols-[1fr_9rem] lg:grid-cols-1">
          <div className="min-w-0">
            <p className="text-sm leading-relaxed text-bright">
              One link for the whole crew. Copy it now, because it’s only shown once. Anyone who has it can log extras on this job.
            </p>
            <p className="my-3 break-all rounded border border-line p-3 text-sm text-bright">{link}</p>
            <CopyButton text={link} label="the crew link" />
          </div>
          <Qr text={link} label="QR code for the crew link" />
        </div>
      ) : (
        <>
          <p className="mb-3 mt-1 max-w-prose text-sm leading-relaxed text-fog">
            {since
              ? `Working since ${since}. Lost it, or did someone leave? A new link stops the old one.`
              : "Your crew logs extras from this link. No account, no app."}
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => (since ? dialog.current?.showModal() : run())}
            className={`${since ? buttonGhost : buttonPrimary} ${button}`}
          >
            {pending ? "Making it" : since ? "Replace the link" : "Make the crew link"}
          </button>
          <p role="status" className="mt-2 text-sm text-bright empty:hidden">
            {answer && "error" in answer ? answer.error : null}
          </p>
        </>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="replace-title"
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded border border-line bg-surface p-6 text-bright backdrop:bg-black/60"
      >
        <h2 id="replace-title" className="font-display text-xl font-bold">
          Replace the crew link?
        </h2>
        <p className="mt-2 text-sm leading-relaxed">The old link stops at once. Your foreman needs the new one.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => dialog.current?.close()} className={`${buttonGhost} ${button}`}>
            Keep it
          </button>
          <button type="button" disabled={pending} onClick={run} className={`${buttonPrimary} ${button}`}>
            {pending ? "Making it" : "Replace the link"}
          </button>
        </div>
      </dialog>
    </section>
  );
}
