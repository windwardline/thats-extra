import type { Metadata } from "next";
import Link from "next/link";
import { OfficeFrame } from "@/components/office-frame";
import { Badge, Button } from "@/components/ui";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { listJobs } from "@/lib/office/jobs";
import { TRADE_LABELS } from "@/lib/office/labels";

export const metadata: Metadata = { title: "Jobs — That's Extra" };

export default async function JobsPage() {
  const viewer = await requireOffice();
  const jobs = await listJobs(getDb(), viewer);
  const add = viewer.suspended ? null : <Button href="/app/jobs/new">Add a job</Button>;
  return (
    <OfficeFrame viewer={viewer} title="Jobs" aside={jobs.length ? add : null}>
      {jobs.length ? (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {jobs.map((job) => (
            <li key={job.id}>
              <Link
                href={`/app/jobs/${job.id}`}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber"
              >
                <span className="min-w-0">
                  <span className="block break-words font-medium text-bright">{job.name}</span>
                  <span className="block break-words text-sm text-fog">
                    {job.gcName} · {TRADE_LABELS[job.trade]}
                  </span>
                </span>
                {job.closed ? <Badge>Closed</Badge> : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className="mb-5 text-bright">{viewer.suspended ? "No jobs yet." : "No jobs yet. Add the first one."}</p>
          {add}
        </>
      )}
    </OfficeFrame>
  );
}
