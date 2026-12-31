import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { saveOrder, writeWording } from "@/app/(private)/app/extra-actions";
import { OfficeFrame } from "@/components/office-frame";
import { OrderDocument } from "@/components/order-document";
import { OrderForm } from "@/components/order-form";
import { PrintButton } from "@/components/print-button";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { getChangeOrder, isOutOfDate, ORDER_LIMITS } from "@/lib/office/change-orders";
import { getExtra } from "@/lib/office/extras";
import { getJob } from "@/lib/office/jobs";

export const metadata: Metadata = { title: "Change order: That’s Extra" };

export default async function ChangeOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireOffice();
  const { id } = await params;
  const db = getDb();
  const found = await getExtra(db, viewer, id);
  const job = found && (await getJob(db, viewer, found.extra.jobId));
  if (!found || !job) notFound();
  const { extra } = found;
  const order = await getChangeOrder(db, viewer, id);
  const answered = extra.answer;
  const editable = extra.status !== "void" && !viewer.suspended;
  const stale = !!order && isOutOfDate(order, extra);
  return (
    <OfficeFrame viewer={viewer} title="Change order" back={{ href: `/app/extras/${extra.id}`, label: `extra ${extra.number}` }} wide>
      <div className={order && editable ? "grid items-start gap-x-12 gap-y-10 lg:grid-cols-[22rem_minmax(0,1fr)] print:block" : ""}>
      {editable ? (
        <div className="print-hidden max-w-2xl">
          {!answered ? (
            <p className="mb-5 text-base leading-relaxed text-bright">
              {extra.askedBy} hasn’t confirmed this yet, and the document says so. You can write it now and print it after.
            </p>
          ) : null}
          <OrderForm
            save={saveOrder.bind(null, extra.id, { version: extra.version, status: extra.status })}
            draft={writeWording.bind(null, extra.id)}
            fields={[
              { name: "title", label: "Title", value: order?.title, maxLength: ORDER_LIMITS.title },
              { name: "scope", label: "Work", kind: "lines", rows: 5, value: order?.scope, maxLength: ORDER_LIMITS.scope },
              { name: "labor", label: "Labor", kind: "lines", rows: 2, value: order ? order.labor : extra.labor, maxLength: ORDER_LIMITS.labor },
              { name: "material", label: "Material", kind: "lines", rows: 2, value: order ? order.material : extra.material, maxLength: ORDER_LIMITS.material },
              { name: "schedule", label: "Schedule (optional)", kind: "lines", rows: 2, value: order?.schedule, maxLength: ORDER_LIMITS.schedule },
              { name: "amount", label: "Amount (leave empty if it isn’t priced)", kind: "money", value: order?.cents == null ? "" : (order.cents / 100).toFixed(2), maxLength: 20 },
            ]}
          />
        </div>
      ) : null}
      {order ? (
        <div className="min-w-0 max-w-3xl">
          <div className="print-hidden mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 text-sm text-bright">
              {extra.status === "void"
                ? null
                : stale
                  ? "The request or its answer changed after this was saved. Check the wording, then save it again."
                  : answered === "disputed"
                    ? `${extra.answeredName} disputed this. Settle it before you send this out.`
                    : null}
            </p>
            <PrintButton />
          </div>
          <OrderDocument
            company={viewer.companyName}
            gc={job.gcName}
            job={job.name}
            number={extra.number}
            date={new Intl.DateTimeFormat("en-US", { timeZone: job.timeZone, dateStyle: "long" }).format(order.updatedAt)}
            timeZone={job.timeZone}
            order={order}
            record={{
              request: extra.request,
              askedBy: extra.askedBy,
              loggedBy: extra.loggedBy,
              loggedAt: extra.createdAt.toISOString(),
              correctedAt: extra.correctedAt?.toISOString() ?? null,
              answer:
                answered && extra.answeredName && extra.answeredAt
                  ? { answer: answered, name: extra.answeredName, at: extra.answeredAt.toISOString(), reason: extra.reason }
                  : null,
            }}
            voided={extra.voidReason}
          />
        </div>
      ) : null}
      </div>
    </OfficeFrame>
  );
}
