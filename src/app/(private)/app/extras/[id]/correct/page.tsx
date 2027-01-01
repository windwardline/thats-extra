import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { correctRequest } from "@/app/(private)/app/extra-actions";
import { OfficeFrame } from "@/components/office-frame";
import { RecordForm } from "@/components/record-form";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { LIMITS } from "@/lib/extras/extras-shared";
import { getExtra } from "@/lib/office/extras";

export const metadata: Metadata = { title: "Correct the request: That’s Extra" };

export default async function CorrectPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireOffice();
  const found = await getExtra(getDb(), viewer, (await params).id);
  if (!found || found.extra.status === "void") notFound();
  const { extra } = found;
  return (
    <OfficeFrame viewer={viewer} title="Correct the request" back={{ href: `/app/extras/${extra.id}`, label: `extra ${extra.number}` }}>
      {viewer.suspended ? null : (
        <div className="max-w-xl">
          {extra.status === "disputed" && extra.reason ? (
            <blockquote className="mb-5">
              <p className="break-words text-lg font-medium leading-snug text-pen">{extra.reason}</p>
              <p className="mt-1 text-sm text-fog">What {extra.answeredName} said isn’t right</p>
            </blockquote>
          ) : null}
          <p className="mb-5 text-base leading-relaxed text-bright">
            {extra.status === "not_sent"
              ? "The old wording stays in the history."
              : `This needs a new answer from ${extra.askedBy}, and any earlier link stops. The old wording and its answer stay in the history.`}
          </p>
          <RecordForm
            action={correctRequest.bind(null, extra.id, extra.version)}
            button="Save the correction"
            primary
            keep
            fields={[
              { name: "request", label: "What did they ask you to do?", kind: "lines", rows: 4, value: extra.request, maxLength: LIMITS.request },
              { name: "askedBy", label: "Who asked?", value: extra.askedBy, maxLength: 120, half: true },
              { name: "location", label: "Where on the job? (optional)", value: extra.location, maxLength: LIMITS.location, half: true },
            ]}
          />
        </div>
      )}
    </OfficeFrame>
  );
}
