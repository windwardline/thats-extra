import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { addEntry, changeNotes, getLink, strikeEntry, voidWithReason } from "@/app/(private)/app/extra-actions";
import { ActionButton } from "@/components/action-button";
import { OfficeFrame } from "@/components/office-frame";
import { OfficeSend } from "@/components/office-send";
import { RecordForm } from "@/components/record-form";
import { AnswerStamp, Sheet, StatusMark, TicketHead, VoidStamp, Written } from "@/components/ticket";
import { Button } from "@/components/ui";
import { requireOffice } from "@/lib/auth/viewer";
import { getDb } from "@/lib/db/client";
import { LIMITS } from "@/lib/extras/extras-shared";
import { BILLING_LABELS, firstName, formatDay, formatMoney, formatWhen } from "@/lib/format";
import { BILLING_KINDS, billingStatus, listBilling, totals } from "@/lib/office/billing";
import { getChangeOrder, isOutOfDate } from "@/lib/office/change-orders";
import { getExtra, type HistoryLine } from "@/lib/office/extras";
import { describe } from "@/lib/office/history";
import { getJob } from "@/lib/office/jobs";

export const metadata: Metadata = { title: "Extra: That’s Extra" };

/** "Dana Reyes, from the crew link, ". Nobody is named for an opening. */
function whoDid({ kind, who, whoKind }: HistoryLine): string {
  if (kind === "link_opened") return "";
  return whoKind === "gc" ? `${who}, from the link, ` : whoKind === "crew" ? `${who}, from the crew link, ` : `${who}, `;
}

const heading = "font-display text-2xl font-bold text-bright";

export default async function ExtraPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireOffice();
  const { id } = await params;
  const db = getDb();
  const found = await getExtra(db, viewer, id);
  const job = found && (await getJob(db, viewer, found.extra.jobId));
  if (!found || !job) notFound();
  const { extra, history, answers } = found;
  const [entries, order] = await Promise.all([listBilling(db, viewer, id), getChangeOrder(db, viewer, id)]);
  const money = totals(entries);
  const when = (at: Date) => formatWhen(at, job.timeZone);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: job.timeZone }).format(new Date());
  const live = extra.status !== "void" && !viewer.suspended;
  const unanswered = extra.status === "not_sent" || extra.status === "waiting";
  const ranOut = extra.status === "waiting" && !!extra.linkExpiresAt && extra.linkExpiresAt <= new Date();
  const answer = extra.status === "confirmed" || extra.status === "disputed" ? extra.status : null;

  return (
    <OfficeFrame viewer={viewer} title={`Extra ${extra.number}`} back={{ href: `/app/jobs/${job.id}`, label: job.name }} wide>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0">
      <Sheet>
        <TicketHead company={viewer.companyName} job={`${job.name}, for ${job.gcName}`} number={extra.number} />
        <dl className="mt-3 space-y-2.5">
          <Written label="Extra work requested" large struck={extra.status === "void"}>
            {extra.request}
          </Written>
          <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            <Written label="Asked for by">{extra.askedBy}</Written>
            {extra.location ? <Written label="Where">{extra.location}</Written> : null}
            <Written label="Written down by">
              {extra.loggedBy}, {when(extra.createdAt)}
              {extra.correctedAt ? `. Corrected by the office, ${when(extra.correctedAt)}` : null}
            </Written>
            <Written label="Work started?">{extra.started ? "Yes" : "Not yet"}</Written>
          </div>
        </dl>
        <div className="mt-5">
          {answer && extra.answeredName && extra.answeredAt ? (
            <>
              <AnswerStamp answer={answer} name={extra.answeredName} when={when(extra.answeredAt)} />
              {extra.reason ? <p className="mt-4 break-words text-base text-bright">They said: {extra.reason}</p> : null}
            </>
          ) : extra.status === "void" ? (
            <VoidStamp reason={extra.voidReason} />
          ) : (
            <StatusMark status={extra.status}>
              {ranOut
                  ? ": the link ran out"
                  : extra.status === "waiting"
                    ? ` on ${firstName(extra.askedBy)}. ${extra.openedAt ? `Opened ${when(extra.openedAt)}` : "Not opened yet"}.`
                    : null}
            </StatusMark>
          )}
        </div>
      </Sheet>

      {live ? (
        <div className="mt-5 space-y-4">
          {unanswered ? <OfficeSend make={getLink.bind(null, extra.id)} again={extra.status === "waiting"} /> : null}
          <div className="flex flex-wrap gap-2">
            <Button href={`/app/extras/${extra.id}/change-order`} variant={unanswered ? "ghost" : "primary"}>
              {order ? "Open the change order" : "Write the change order"}
            </Button>
            <Button href={`/app/extras/${extra.id}/correct`} variant="ghost">
              Correct the request
            </Button>
          </div>
          {order && isOutOfDate(order, extra) ? (
            <p className="text-sm text-bright">The request or its answer changed after the change order was saved. Check it, then save it again.</p>
          ) : null}
        </div>
      ) : null}

      <section className="mt-10">
        <h2 className={heading}>Billing</h2>
        <dl className="mt-3 flex flex-wrap gap-x-10 gap-y-3">
          {(["submitted", "approved", "paid"] as const).map((key) => (
            <div key={key}>
              <dt className="text-sm text-fog">{BILLING_LABELS[key]}</dt>
              <dd className="font-display text-xl font-bold tabular-nums text-bright">{formatMoney(money[key])}</dd>
            </div>
          ))}
        </dl>
        {billingStatus(entries) === "rejected" ? (
          <p className="mt-3 text-base font-medium text-bright">The GC rejected the last amount submitted.</p>
        ) : null}
        {entries.length ? (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5">
                <span className={`min-w-0 break-words text-base text-bright ${entry.struck ? "line-through" : ""}`}>
                  {formatDay(entry.dated)}: {BILLING_LABELS[entry.kind].toLowerCase()}
                  {entry.cents || entry.kind !== "rejected" ? ` ${formatMoney(entry.cents)}` : ""}
                  {entry.note ? `, ${entry.note}` : ""}
                </span>
                {entry.struck ? (
                  <span className="text-sm text-fog">Crossed out</span>
                ) : live ? (
                  <ActionButton
                    action={strikeEntry.bind(null, extra.id, entry.id)}
                    label="Cross out"
                    name={`${BILLING_LABELS[entry.kind].toLowerCase()} ${formatMoney(entry.cents)}`}
                    ask={{ title: "Cross out this entry?", body: "It stops counting in the totals. The line stays on the record." }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {live ? (
          <details className="mt-3" open={!entries.length && !!answer}>
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-bright underline underline-offset-4">
              Add a billing entry
            </summary>
            <div className="mt-2 max-w-xl">
              <RecordForm
                action={addEntry.bind(null, extra.id)}
                button="Add entry"
                fields={[
                  { name: "kind", label: "What happened", kind: "choice", half: true, options: BILLING_KINDS.map((k) => ({ value: k, label: BILLING_LABELS[k] })) },
                  { name: "amount", label: "Amount", kind: "money", value: order?.cents == null ? "" : (order.cents / 100).toFixed(2), maxLength: 20, half: true },
                  { name: "dated", label: "Date on the paperwork", kind: "date", value: today, half: true },
                  { name: "note", label: "Note (optional)", maxLength: 300, half: true },
                ]}
              />
            </div>
          </details>
        ) : null}
      </section>

      <section className="mt-10">
        <h2 className={heading}>Job notes</h2>
        <p className="mb-3 mt-1 text-sm text-fog">The page the superintendent answers doesn’t show these. They start off the labor and material on the change order.</p>
        {live ? (
          <div className="max-w-xl">
            <RecordForm
              action={changeNotes.bind(null, extra.id)}
              button="Save notes"
              keep
              fields={[
                { name: "labor", label: "Crew and hours", kind: "lines", rows: 2, value: extra.labor, maxLength: LIMITS.labor },
                { name: "material", label: "Material", kind: "lines", rows: 2, value: extra.material, maxLength: LIMITS.material },
                { name: "started", label: "Work has started", kind: "check", value: extra.started ? "on" : "" },
              ]}
            />
          </div>
        ) : (
          <p className="whitespace-pre-line break-words text-base text-bright">
            {[extra.labor, extra.material].filter(Boolean).join("\n") || "None."}
          </p>
        )}
      </section>

      {live ? (
        <section className="mt-10 border-t border-line pt-5">
          <details>
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-bright underline underline-offset-4">
              Void this extra
            </summary>
            <div className="mt-2 max-w-xl">
              <p className="mb-3 text-sm leading-relaxed text-bright">Its link stops, and it can’t be changed again. The record stays.</p>
              <RecordForm
                action={voidWithReason.bind(null, extra.id)}
                button="Void it"
                fields={[{ name: "reason", label: "Why?", maxLength: LIMITS.reason }]}
              />
            </div>
          </details>
        </section>
      ) : null}
      </div>
      <section className="min-w-0">
        <h2 className={heading}>History</h2>
        <ol className="mt-3 space-y-3">
          {history.map((line) => (
            <li key={line.id} className="text-base text-bright">
              <span className="break-words">{describe(line)}</span>
              <span className="block break-words text-sm text-fog">
                {whoDid(line)}
                {when(line.at)}
              </span>
            </li>
          ))}
        </ol>
        {answers.length ? (
          <details className="mt-4">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-bright underline underline-offset-4">
              What was kept with {answers.length === 1 ? "the answer" : "each answer"}
            </summary>
            <ul className="mt-2 space-y-3">
              {answers.map((a) => (
                <li key={`${a.version}-${a.at.toISOString()}`} className="break-words text-sm leading-relaxed text-bright">
                  {a.name} {a.answer === "confirmed" ? "confirmed" : "disputed"} version {a.version} on {when(a.at)}. Network address {a.ip}. Browser:{" "}
                  {a.browser}. The name is what they typed. We don’t check it.
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>
      </div>
    </OfficeFrame>
  );
}
