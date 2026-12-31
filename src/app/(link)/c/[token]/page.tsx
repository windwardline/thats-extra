import type { Metadata } from "next";
import { giveAnswer, opened } from "@/app/(link)/c/[token]/actions";
import { ConfirmTicket, WrongPhone } from "@/components/confirm-ticket";
import { Sheet, TicketHead, Written } from "@/components/ticket";
import { getDb } from "@/lib/db/client";
import { isSender } from "@/lib/extras/actions-support";
import { viewConfirmation } from "@/lib/extras/confirm";

export const metadata: Metadata = { title: "Did you ask for this?" };

const GONE = {
  expired: ["This link has run out.", "Links work for 30 days. Ask whoever sent it for a new one."],
  replaced: ["This link has stopped.", "The request was changed or taken back, or you were sent a newer link. Look for the latest message, or ask whoever sent it."],
  missing: ["This link doesn’t work.", "Check that the whole address was copied, or ask whoever sent it."],
} as const;

export default async function ConfirmPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await viewConfirmation(getDb(), token, new Date());
  if (view.state !== "open" && view.state !== "answered") {
    const [title, body] = GONE[view.state];
    return (
      <>
        <h1 className="font-display text-3xl font-bold text-bright">{title}</h1>
        <p className="mt-2 text-base text-bright">{body}</p>
      </>
    );
  }
  if (view.state === "open" && (await isSender(view.jobId))) {
    return (
      <Sheet copy="gc">
        <TicketHead company={view.shown.company} job={view.shown.job} number={view.shown.number} as="h1" />
        <dl className="mt-3">
          <Written label="Extra work requested" large>
            {view.shown.request}
          </Written>
        </dl>
        <WrongPhone askedBy={view.shown.askedBy} />
      </Sheet>
    );
  }
  return (
    <ConfirmTicket
      shown={view.shown}
      receipt={view.state === "answered" ? { ...view.receipt, at: view.receipt.at.toISOString() } : undefined}
      onAnswer={giveAnswer.bind(null, token)}
      onOpened={view.state === "open" ? opened.bind(null, token) : undefined}
    />
  );
}
