import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { logFromOffice } from "@/app/(private)/app/extra-actions";
import { ExtraForm } from "@/components/extra-form";
import { OfficeFrame } from "@/components/office-frame";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { getJob } from "@/lib/office/jobs";

export const metadata: Metadata = { title: "Log an extra — That's Extra" };

export default async function LogPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireOffice();
  const job = await getJob(getDb(), viewer, (await params).id);
  if (!job || job.closed) notFound();
  return (
    <OfficeFrame viewer={viewer} title="Log an extra" back={{ href: `/app/jobs/${job.id}`, label: job.name }}>
      {viewer.suspended ? null : <ExtraForm action={logFromOffice.bind(null, job.id)} button="Save extra" />}
    </OfficeFrame>
  );
}
