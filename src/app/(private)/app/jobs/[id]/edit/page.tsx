import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { correctGc, correctJob } from "@/app/(private)/app/actions";
import { JobForm } from "@/components/job-form";
import { OfficeFrame } from "@/components/office-frame";
import { RecordForm } from "@/components/record-form";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { listGcs } from "@/lib/office/gcs";
import { getJob } from "@/lib/office/jobs";

export const metadata: Metadata = { title: "Correct details: That’s Extra" };

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireOffice();
  const job = await getJob(getDb(), viewer, (await params).id);
  if (!job) notFound();
  const { name, gcId, trade, timeZone, noticeDays } = job;
  const seen = { name, gcId, trade, timeZone, noticeDays };
  return (
    <OfficeFrame viewer={viewer} title="Correct details" back={{ href: `/app/jobs/${job.id}`, label: job.name }}>
      {viewer.suspended ? null : (
        <>
          <JobForm action={correctJob.bind(null, job.id, seen)} gcs={await listGcs(getDb(), viewer)} button="Save" job={seen} />
          <details className="mt-10 max-w-xl border-t border-line pt-5">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-bright underline underline-offset-4">
              Correct the name {job.gcName}
            </summary>
            <p className="mb-3 mt-2 text-sm leading-relaxed text-bright">
              It changes on all of their jobs, and on change orders you print from now on.
            </p>
            <RecordForm
              key={job.gcId}
              action={correctGc.bind(null, job.gcId, job.gcName)}
              button="Save the name"
              keep
              fields={[{ name: "gcName", label: "General contractor’s name", value: job.gcName, maxLength: 120 }]}
            />
          </details>
        </>
      )}
    </OfficeFrame>
  );
}
