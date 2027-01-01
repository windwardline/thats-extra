import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { correctJob } from "@/app/(private)/app/actions";
import { JobForm } from "@/components/job-form";
import { OfficeFrame } from "@/components/office-frame";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { listGcs } from "@/lib/office/gcs";
import { getJob } from "@/lib/office/jobs";

export const metadata: Metadata = { title: "Correct details: That’s Extra" };

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireOffice();
  const job = await getJob(getDb(), viewer, (await params).id);
  if (!job) notFound();
  return (
    <OfficeFrame viewer={viewer} title="Correct details" back={{ href: `/app/jobs/${job.id}`, label: job.name }}>
      {viewer.suspended ? null : (
        <JobForm action={correctJob.bind(null, job.id)} gcs={await listGcs(getDb(), viewer)} button="Save" job={job} />
      )}
    </OfficeFrame>
  );
}
