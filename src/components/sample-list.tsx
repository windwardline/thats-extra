"use client";

import { ExtraList, Totals, type ListedExtra } from "@/components/extra-list";
import { Button } from "@/components/ui";
import type { ExtraInput } from "@/lib/extras/extras-shared";
import { dayIn } from "@/lib/extras/next-step";
import { SAMPLE_EXTRA, SAMPLE_JOB } from "@/lib/sample";

const DAY = 24 * 60 * 60 * 1_000;
const NOTICE_DAYS = 7;

type Mine = Pick<ListedExtra, "status" | "answeredName" | "createdAt" | "priced"> & Pick<ExtraInput, "request" | "askedBy">;

/** The job's other extras, all made up, dated back from the one just logged. */
function others(from: Date): ListedExtra[] {
  const ago = (days: number) => new Date(from.getTime() - days * DAY);
  const base = {
    askedBy: SAMPLE_EXTRA.askedBy,
    answeredName: SAMPLE_EXTRA.askedBy,
    openedAt: from,
    timeZone: SAMPLE_JOB.timeZone,
    noticeDays: NOTICE_DAYS,
    noticeSentOn: null,
    priced: null,
    billing: null,
    submitted: null,
    approved: null,
    paid: null,
  };
  const extra = (number: number, days: number, request: string, rest: Partial<ListedExtra>): ListedExtra => ({
    ...base,
    id: String(number),
    number,
    request,
    status: "confirmed",
    createdAt: ago(days),
    linkMadeAt: ago(days),
    linkExpiresAt: new Date(ago(days).getTime() + 30 * DAY),
    ...rest,
  });
  return [
    extra(13, 5, "Add two receptacles at the coffee bar, Level 2", {}),
    extra(12, 2, "Reroute the feeder around the new duct chase, Corridor 210", { status: "waiting", answeredName: null, openedAt: null }),
    extra(11, 16, "Replace the exit signs the painters took down", {
      priced: 64_000, billing: "submitted", submitted: 64_000, noticeSentOn: dayIn(ago(15), SAMPLE_JOB.timeZone),
    }),
    extra(10, 24, "Temporary power for the elevator crew", { priced: 210_000, billing: "approved", submitted: 210_000, approved: 210_000 }),
    extra(9, 38, "Raise the panel in Room 118 for the millwork", {
      priced: 132_500, billing: "paid", submitted: 132_500, approved: 132_500, paid: 132_500,
    }),
  ];
}

/** Where the demo ends: the visitor's extra, on the list an office works from. */
export function SampleList({ mine }: { mine: Mine }) {
  const rest = others(mine.createdAt);
  const extras: ListedExtra[] = [
    { ...rest[0], ...mine, id: "mine", number: SAMPLE_JOB.number, linkMadeAt: mine.createdAt },
    ...rest,
  ];
  const sum = (key: "submitted" | "approved" | "paid") => extras.reduce((total, e) => total + (e[key] ?? 0), 0);
  return (
    <section className="print-hidden mt-14 border-t border-line pt-10">
      <h2 className="font-display text-3xl font-bold leading-tight text-bright">Yours is the top line.</h2>
      <p className="mt-2 max-w-prose text-base leading-relaxed text-bright sm:text-lg sm:leading-relaxed">
        This is the list your office works from. It says what each extra needs next, and when written notice is due on a contract
        that allows {NOTICE_DAYS} days. The other five are made up.
      </p>
      <div className="mt-8 max-w-4xl">
        <Totals submitted={sum("submitted")} approved={sum("approved")} paid={sum("paid")} />
        <div className="mt-6">
          <ExtraList extras={extras} now={mine.createdAt} />
        </div>
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button href="/how-it-works">How it works</Button>
        <Button href="https://github.com/windwardline/thats-extra" variant="ghost">
          Read the source
        </Button>
      </div>
    </section>
  );
}
