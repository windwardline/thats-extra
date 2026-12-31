import type { Metadata } from "next";
import { CrewJob } from "@/components/crew-job";
import { logExtra, resend } from "@/app/(link)/j/[token]/actions";
import { getDb } from "@/lib/db/client";
import { crewView } from "@/lib/extras/crew";

export const metadata: Metadata = { title: "Log an extra" };

export default async function CrewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const view = await crewView(getDb(), token);
  if (!view || !view.job.open) {
    return (
      <>
        <h1 className="font-display text-3xl font-bold text-bright">
          {view ? "This job isn't taking extras right now." : "This link doesn't work anymore."}
        </h1>
        <p className="mt-2 text-base text-bright">
          {view ? "Your office closed the job or paused the account. Call them to check." : "Your office may have replaced it. Ask them for the new one."}
        </p>
      </>
    );
  }
  const { job, extras } = view;
  return (
    <CrewJob
      job={{ id: job.id, name: job.name, company: job.companyName, timeZone: job.timeZone }}
      // Only what a crew sees. The notes stay with the office.
      extras={extras.map((e) => ({
        id: e.id,
        number: e.number,
        request: e.request,
        askedBy: e.askedBy,
        status: e.status,
        answeredName: e.answeredName,
        answeredAt: e.answeredAt?.toISOString() ?? null,
        reason: e.reason,
        expired: e.status === "waiting" && !!e.linkExpiresAt && e.linkExpiresAt <= new Date(),
        opened: !!e.openedAt,
      }))}
      log={logExtra.bind(null, token)}
      resend={resend.bind(null, token)}
    />
  );
}
