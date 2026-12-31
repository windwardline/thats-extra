import type { Metadata } from "next";
import { createJob } from "@/app/(private)/app/actions";
import { JobForm } from "@/components/job-form";
import { OfficeFrame } from "@/components/office-frame";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { listGcs } from "@/lib/office/gcs";

export const metadata: Metadata = { title: "Add a job — That's Extra" };

export default async function NewJobPage() {
  const viewer = await requireOffice();
  return (
    <OfficeFrame viewer={viewer} title="Add a job">
      {viewer.suspended ? null : <JobForm action={createJob} gcs={await listGcs(getDb(), viewer)} button="Add job" />}
    </OfficeFrame>
  );
}
