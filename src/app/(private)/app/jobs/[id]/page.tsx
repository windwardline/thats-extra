import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { closeJob } from "@/app/(private)/app/actions";
import { newCrewLink } from "@/app/(private)/app/extra-actions";
import { ActionButton } from "@/components/action-button";
import { CrewLink } from "@/components/crew-link";
import { OfficeFrame } from "@/components/office-frame";
import { StatusMark } from "@/components/ticket";
import { Badge, Button, buttonGhost } from "@/components/ui";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { firstName, formatWhen } from "@/lib/format";
import { crewLinkSince, listExtras } from "@/lib/office/extras";
import { getJob } from "@/lib/office/jobs";
import { TRADE_LABELS } from "@/lib/office/labels";

export const metadata: Metadata = { title: "Job: That’s Extra" };

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireOffice();
  const { id } = await params;
  const job = await getJob(getDb(), viewer, id);
  if (!job) notFound();
  const [extras, since] = await Promise.all([listExtras(getDb(), viewer, id), crewLinkSince(getDb(), viewer, id)]);
  const open = !viewer.suspended && !job.closed;
  return (
    <OfficeFrame viewer={viewer} title={job.name} back={{ href: "/app", label: "Jobs" }} aside={job.closed ? <Badge>Closed</Badge> : null} wide>
      <p className="-mt-4 mb-6 text-base text-fog">
        {TRADE_LABELS[job.trade]} for {job.gcName}
      </p>
      <div className={open ? "grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]" : ""}>
      {open ? <div className="lg:order-2"><CrewLink make={newCrewLink.bind(null, job.id)} since={since ? formatWhen(since, job.timeZone) : null} /></div> : null}
      <div className="min-w-0">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-bold text-bright">Extras</h2>
        {open ? <Button href={`/app/jobs/${job.id}/log`} variant="ghost">Log an extra</Button> : null}
      </div>
      {extras.length ? (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {extras.map((extra) => (
            <li key={extra.id}>
              <Link
                href={`/app/extras/${extra.id}`}
                className="grid grid-cols-[auto_1fr] gap-x-4 -mx-2 px-2 py-3.5 transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber"
              >
                <span className="font-display text-lg font-semibold leading-snug tabular-nums text-fog">{extra.number}</span>
                <span className="min-w-0">
                  <span className={`block break-words text-base font-medium leading-snug text-bright ${extra.status === "void" ? "line-through" : ""}`}>
                    {extra.request}
                  </span>
                  <span className="mt-1 block">
                    <StatusMark status={extra.status}>
                      {extra.answeredName && extra.status !== "void"
                        ? ` by ${extra.answeredName}`
                        : extra.status === "waiting"
                          ? extra.linkExpiresAt && extra.linkExpiresAt <= new Date()
                            ? `: ${firstName(extra.askedBy)}'s link ran out`
                            : ` on ${firstName(extra.askedBy)} since ${formatWhen(extra.linkMadeAt!, job.timeZone)}`
                          : null}
                    </StatusMark>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-base text-bright">{job.closed ? "None were logged." : "None yet. Your foreman logs them from the crew link."}</p>
      )}

      </div>
      </div>

      {viewer.suspended ? null : (
        <div className="mt-10 flex flex-wrap items-center gap-2 border-t border-line pt-5">
          <Link href={`/app/jobs/${job.id}/edit`} className={`${buttonGhost} min-h-11 px-4 text-sm font-semibold`}>
            Correct job details
          </Link>
          <ActionButton
            action={closeJob.bind(null, job.id, !job.closed)}
            label={job.closed ? "Reopen job" : "Close job"}
            ask={job.closed ? undefined : { title: `Close ${job.name}?`, body: "The crew link stops until you reopen it. Links already with the GC keep working." }}
          />
        </div>
      )}
    </OfficeFrame>
  );
}
