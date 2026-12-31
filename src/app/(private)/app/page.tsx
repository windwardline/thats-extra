import type { Metadata } from "next";
import Link from "next/link";
import { OfficeFrame } from "@/components/office-frame";
import { StatusMark } from "@/components/ticket";
import { Badge, Button } from "@/components/ui";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { formatMoney } from "@/lib/format";
import { summarizeJobs } from "@/lib/office/billing";
import { listJobs } from "@/lib/office/jobs";

export const metadata: Metadata = { title: "Jobs: That’s Extra" };

export default async function JobsPage() {
  const viewer = await requireOffice();
  const [jobs, summaries] = await Promise.all([listJobs(getDb(), viewer), summarizeJobs(getDb(), viewer)]);
  const about = new Map(summaries.map((s) => [s.jobId, s]));
  const sum = (key: "submitted" | "approved" | "paid") => summaries.reduce((total, s) => total + s[key], 0);
  const add = viewer.suspended ? null : <Button href="/app/jobs/new">Add a job</Button>;
  if (!jobs.length) {
    return (
      <OfficeFrame viewer={viewer} title="Jobs">
        <p className="mb-5 max-w-prose text-base leading-relaxed text-bright">
          {viewer.suspended ? "No jobs yet." : "Add a job, then send its crew link to your foreman. Extras they log show up here."}
        </p>
        {add}
      </OfficeFrame>
    );
  }
  return (
    <OfficeFrame viewer={viewer} title="Jobs" aside={add} wide>
      {summaries.some((s) => s.submitted || s.approved || s.paid) ? (
      <dl className="mb-6 flex flex-wrap gap-x-10 gap-y-3">
        {(["submitted", "approved", "paid"] as const).map((key) => (
          <div key={key}>
            <dt className="text-sm text-fog">{key[0].toUpperCase() + key.slice(1)}</dt>
            <dd className="font-display text-2xl font-bold tabular-nums text-bright">{formatMoney(sum(key))}</dd>
          </div>
        ))}
      </dl>
      ) : null}
      <ul className="divide-y divide-line border-y border-line">
        {jobs.map((job) => {
          const s = about.get(job.id);
          return (
            <li key={job.id}>
              <Link
                href={`/app/jobs/${job.id}`}
                className="grid gap-x-6 gap-y-1.5 -mx-2 px-2 py-3.5 transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="break-words text-lg font-semibold leading-snug text-bright">{job.name}</span>
                    {job.closed ? <Badge>Closed</Badge> : null}
                  </span>
                  <span className="block break-words text-sm text-fog">{job.gcName}</span>
                </span>
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {s?.disputed ? <StatusMark status="disputed"> {s.disputed}</StatusMark> : null}
                  {s?.notSent ? <StatusMark status="not_sent"> {s.notSent}</StatusMark> : null}
                  {s?.waiting ? <StatusMark status="waiting"> {s.waiting}</StatusMark> : null}
                  {s?.confirmed ? <StatusMark status="confirmed"> {s.confirmed}</StatusMark> : null}
                  {s ? null : <span className="text-sm text-fog">No extras yet</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {summaries.length ? (
        <p className="mt-5">
          <a href="/app/export" download className="inline-flex min-h-11 items-center text-base font-semibold text-bright underline underline-offset-4">
            Download everything as a spreadsheet
          </a>
        </p>
      ) : null}
    </OfficeFrame>
  );
}
