import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { saveOrder, writeWording } from "@/app/(private)/app/extra-actions";
import { OfficeFrame } from "@/components/office-frame";
import { OrderDesk } from "@/components/order-desk";
import { OrderDocument } from "@/components/order-document";
import { PrintButton } from "@/components/print-button";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { getChangeOrder, isOutOfDate, ORDER_LIMITS } from "@/lib/office/change-orders";
import { getExtra } from "@/lib/office/extras";
import { getJob } from "@/lib/office/jobs";

const load = cache(async (id: string) => {
  const viewer = await requireOffice();
  const found = await getExtra(getDb(), viewer, id);
  const job = found && (await getJob(getDb(), viewer, found.extra.jobId));
  return found && job ? { extra: found.extra, job } : null;
});
type Props = { params: Promise<{ id: string }> };

/** Also the name a browser gives the PDF. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load((await params).id);
  return { title: `Change order${found ? ` ${found.extra.number}, ${found.job.name}` : ""}: That’s Extra` };
}

export default async function ChangeOrderPage({ params }: Props) {
  const viewer = await requireOffice();
  const { id } = await params;
  const db = getDb();
  const found = await load(id);
  if (!found) notFound();
  const { extra, job } = found;
  const order = await getChangeOrder(db, viewer, id);
  const answered = extra.answer;
  const editable = extra.status !== "void" && !viewer.suspended;
  const about = {
    company: viewer.companyName,
    gc: job.gcName,
    job: job.name,
    number: extra.number,
    date: new Intl.DateTimeFormat("en-US", { timeZone: job.timeZone, dateStyle: "long" }).format(order?.updatedAt ?? new Date()),
    timeZone: job.timeZone,
    record: {
      request: extra.request,
      askedBy: extra.askedBy,
      loggedBy: extra.loggedBy,
      loggedAt: extra.createdAt.toISOString(),
      correctedAt: extra.correctedAt?.toISOString() ?? null,
      answer:
        answered && extra.answeredName && extra.answeredAt
          ? { answer: answered, name: extra.answeredName, at: extra.answeredAt.toISOString(), reason: extra.reason }
          : null,
    },
    voided: extra.voidReason,
  };
  const stale = !!order && isOutOfDate(order, extra);
  const notice =
    stale
      ? "The request or its answer changed after this was saved. Check the wording, then save it again."
      : answered === "disputed"
        ? `${extra.answeredName} disputed this. Settle it before you send this out.`
        : answered
          ? null
          : `${extra.askedBy} hasn’t confirmed this yet, and the document says so.`;
  return (
    <OfficeFrame viewer={viewer} title="Change order" back={{ href: `/app/extras/${extra.id}`, label: `extra ${extra.number}` }} wide>
      {editable ? (
        <OrderDesk
          draftKey={`te-order-${extra.id}-${order?.updatedAt.getTime() ?? 0}`}
          start={{
            title: order?.title ?? "",
            scope: order?.scope ?? "",
            labor: order?.labor ?? extra.labor,
            material: order?.material ?? extra.material,
            schedule: order?.schedule ?? "",
            amount: order?.cents == null ? "" : (order.cents / 100).toFixed(2),
          }}
          isSaved={!!order}
          stale={stale}
          limits={ORDER_LIMITS}
          save={saveOrder.bind(null, extra.id, {
            version: extra.version,
            status: extra.status,
            savedAt: order?.updatedAt.getTime() ?? null,
          })}
          draft={writeWording.bind(null, extra.id)}
          notice={notice}
          document={about}
        />
      ) : order ? (
        <div className="max-w-3xl">
          <div className="print-hidden mb-3 flex justify-end">
            <PrintButton />
          </div>
          <OrderDocument {...about} order={order} />
        </div>
      ) : (
        <p className="text-base text-bright">No change order was written for this extra.</p>
      )}
    </OfficeFrame>
  );
}
