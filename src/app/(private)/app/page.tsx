import type { Metadata } from "next";
import Link from "next/link";
import { ExtraList, Totals } from "@/components/extra-list";
import { OfficeFrame } from "@/components/office-frame";
import { StatusMark } from "@/components/ticket";
import { Badge, Button } from "@/components/ui";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { nextStep } from "@/lib/extras/next-step";
import { summarizeJobs } from "@/lib/office/billing";
import { listExtras, type OfficeExtra } from "@/lib/office/extras";
import { listJobs } from "@/lib/office/jobs";

export const metadata: Metadata = { title: "Jobs: That’s Extra" };

/** Enough to start the day on. The rest are one click down. */
const SHOWN = 8;

export default async function JobsPage() {
  const viewer = await requireOffice();
  const db = getDb();
  const [jobs, summaries, extras] = await Promise.all([listJobs(db, viewer), summarizeJobs(db, viewer), listExtras(db, viewer)]);
  const now = new Date();
  const mine = extras
    .map((extra) => ({ extra, rank: nextStep(extra, now)?.rank ?? null }))
    .filter((e): e is { extra: OfficeExtra; rank: number } => e.rank !== null)
    .sort((a, b) => a.rank - b.rank || a.extra.createdAt.getTime() - b.extra.createdAt.getTime())
    .map((e) => e.extra);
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
        <div className="mb-8">
          <Totals submitted={sum("submitted")} approved={sum("approved")} paid={sum("paid")} />
        </div>
      ) : null}
      {mine.length ? (
        <section className="mb-10">
          <h2 className="mb-3 font-display text-2xl font-bold text-bright">Needs you</h2>
          <ExtraList extras={mine.slice(0, SHOWN)} now={now} linked showJob />
          {mine.length > SHOWN ? (
            <details className="mt-1">
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-bright underline underline-offset-4">
                {mine.length - SHOWN} more
              </summary>
              <ExtraList extras={mine.slice(SHOWN)} now={now} linked showJob />
            </details>
          ) : null}
        </section>
      ) : null}
      {mine.length ? <h2 className="mb-3 font-display text-2xl font-bold text-bright">All jobs</h2> : null}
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
                  {!s ? (
                    <span className="text-sm text-fog">No extras yet</span>
                  ) : s.voided && !(s.disputed || s.notSent || s.waiting || s.confirmed) ? (
                    <span className="text-sm text-fog">{s.voided} void</span>
                  ) : null}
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
