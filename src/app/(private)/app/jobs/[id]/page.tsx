import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { closeJob } from "@/app/(private)/app/actions";
import { ActionButton } from "@/components/action-button";
import { OfficeFrame } from "@/components/office-frame";
import { Badge, buttonGhost } from "@/components/ui";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { getJob } from "@/lib/office/jobs";
import { TRADE_LABELS, zoneLabel } from "@/lib/office/labels";

export const metadata: Metadata = { title: "Job — That's Extra" };

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireOffice();
  const job = await getJob(getDb(), viewer, (await params).id);
  if (!job) notFound();
  const details = [
    ["General contractor", job.gcName],
    ["Trade", TRADE_LABELS[job.trade]],
    ["Time zone", zoneLabel(job.timeZone)],
  ];
  return (
    <OfficeFrame viewer={viewer} title={job.name} aside={job.closed ? <Badge>Closed</Badge> : null}>
      <dl className="divide-y divide-line rounded-lg border border-line bg-surface">
        {details.map(([term, detail]) => (
          <div key={term} className="flex flex-wrap justify-between gap-x-4 px-4 py-3 text-sm">
            <dt className="text-fog">{term}</dt>
            <dd className="min-w-0 break-words text-bright">{detail}</dd>
          </div>
        ))}
      </dl>
      {viewer.suspended ? null : (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Link href={`/app/jobs/${job.id}/edit`} className={`${buttonGhost} min-h-11 px-4 text-sm font-semibold`}>
            Correct details
          </Link>
          <ActionButton
            action={closeJob.bind(null, job.id, !job.closed)}
            label={job.closed ? "Reopen job" : "Close job"}
          />
        </div>
      )}
    </OfficeFrame>
  );
}
