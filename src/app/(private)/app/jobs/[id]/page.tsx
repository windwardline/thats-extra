import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { closeJob } from "@/app/(private)/app/actions";
import { newCrewLink } from "@/app/(private)/app/extra-actions";
import { ActionButton } from "@/components/action-button";
import { CrewLink } from "@/components/crew-link";
import { ExtraList } from "@/components/extra-list";
import { HistoryList } from "@/components/history-list";
import { OfficeFrame } from "@/components/office-frame";
import { Badge, Button, buttonGhost } from "@/components/ui";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { formatWhen } from "@/lib/format";
import { crewLinkSince, listExtras } from "@/lib/office/extras";
import { getJob, listJobHistory } from "@/lib/office/jobs";
import { TRADE_LABELS } from "@/lib/office/labels";

const load = cache(async (id: string) => getJob(getDb(), await requireOffice(), id));
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const job = await load((await params).id);
  return { title: `${job?.name ?? "Job"}: That’s Extra` };
}

export default async function JobPage({ params }: Props) {
  const viewer = await requireOffice();
  const { id } = await params;
  const job = await load(id);
  if (!job) notFound();
  const db = getDb();
  const [extras, since, history] = await Promise.all([
    listExtras(db, viewer, id),
    crewLinkSince(db, viewer, id),
    listJobHistory(db, viewer, id),
  ]);
  const open = !viewer.suspended && !job.closed;
  return (
    <OfficeFrame viewer={viewer} title={job.name} back={{ href: "/app", label: "Jobs" }} aside={job.closed ? <Badge>Closed</Badge> : null} wide>
      <p className="-mt-4 mb-6 text-base text-fog">
        {TRADE_LABELS[job.trade]} for {job.gcName}
        {job.noticeDays ? `. Written notice within ${job.noticeDays} ${job.noticeDays === 1 ? "day" : "days"}` : null}
      </p>
      <div className={open ? "grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem]" : ""}>
      {open ? <div className="lg:order-2"><CrewLink make={newCrewLink.bind(null, job.id, since?.getTime() ?? null)} since={since ? formatWhen(since, job.timeZone) : null} /></div> : null}
      <div className="min-w-0">

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-bold text-bright">Extras</h2>
        {open ? <Button href={`/app/jobs/${job.id}/log`} variant="ghost">Log an extra</Button> : null}
      </div>
      {extras.length ? (
        <div className="mt-3">
          <ExtraList extras={extras} now={new Date()} linked />
        </div>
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
      {history.length ? (
        <details className="mt-4">
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-bright underline underline-offset-4">
            Job history
          </summary>
          <HistoryList lines={history} timeZone={job.timeZone} />
        </details>
      ) : null}
    </OfficeFrame>
  );
}
