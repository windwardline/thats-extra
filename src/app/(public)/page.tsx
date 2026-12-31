import { LeakCalculator } from "@/components/leak-calculator";
import { AnswerStamp, Sheet, TicketHead, Written } from "@/components/ticket";
import { Button, Container } from "@/components/ui";
import { firstName, formatWhen, linkMessage } from "@/lib/format";
import { SAMPLE_ANSWERED_AT, SAMPLE_EXTRA, SAMPLE_JOB, SAMPLE_LOGGED_AT } from "@/lib/sample";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/",
  title: "That’s Extra: get extra work confirmed before you do it",
  description:
    "For electrical and HVAC subs. The foreman writes down the extra, the superintendent confirms it from a text, and the office gets a change order with the answer on it.",
});

const h2 = "font-display text-3xl font-bold leading-[1.05] text-bright sm:text-5xl";
const when = (at: string) => formatWhen(at, SAMPLE_JOB.timeZone);
const asker = firstName(SAMPLE_EXTRA.askedBy);

export default function Home() {
  return (
    <>
      <section>
        <Container className="grid gap-x-14 gap-y-10 pb-12 pt-8 sm:pt-16 lg:grid-cols-[1fr_29rem] lg:items-center lg:pb-24 lg:pt-20">
          <div>
            <h1 className="max-w-[13ch] font-display text-[2.75rem] font-bold leading-[0.98] tracking-[-0.015em] text-bright sm:text-7xl">
              Every &ldquo;can you just&rdquo; should come with a change order.
            </h1>
            <p className="mt-6 max-w-[34rem] text-base leading-relaxed text-bright sm:text-xl sm:leading-relaxed">
              Your foreman writes down the extra and who asked for it. The superintendent confirms it from a text. Your office
              gets a change order with that answer printed on it.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button href="/demo">Try it as all three</Button>
              <Button href="/how-it-works" variant="ghost">
                How it works
              </Button>
            </div>
            <p className="mt-4 text-sm text-fog">Takes a minute. Nothing to sign up for.</p>
          </div>
          <div className="sheet-stack">
            <Sheet>
              <TicketHead company={SAMPLE_JOB.company} job={SAMPLE_JOB.job} number={SAMPLE_JOB.number} />
              <dl className="mt-3 space-y-2.5">
                <Written label="Extra work requested" large>
                  {SAMPLE_EXTRA.request}
                </Written>
                <div className="grid grid-cols-2 gap-x-5 gap-y-2.5">
                  <Written label="Asked for by">{SAMPLE_EXTRA.askedBy}</Written>
                  <Written label="Where">{SAMPLE_EXTRA.location}</Written>
                </div>
                <Written label="Written down by">
                  {SAMPLE_EXTRA.loggedBy}, {when(SAMPLE_LOGGED_AT)}
                </Written>
              </dl>
              <div className="mt-5 flex justify-end pr-2">
                <AnswerStamp answer="confirmed" name={SAMPLE_EXTRA.askedBy} when={when(SAMPLE_ANSWERED_AT)} lands />
              </div>
            </Sheet>
          </div>
        </Container>
      </section>

      <section className="border-t border-line bg-surface">
        <Container className="py-11 sm:py-16 lg:py-24">
          <h2 className={`${h2} max-w-[18ch]`}>By Friday, nobody remembers who asked.</h2>
          <div className="mt-6 grid gap-x-14 gap-y-5 text-base leading-relaxed sm:text-lg sm:leading-relaxed text-bright lg:grid-cols-2">
            <p>
              The superintendent says it walking past. Your crew does it, because the ceiling closes tomorrow. The material comes
              off the truck. Three weeks later your PM is putting it back together from a text thread, and the GC asks who
              approved it.
            </p>
            <p>
              The work was real and so was the ask. What’s missing is one line, from the person who asked, on the day they
              asked. That’s the only thing this does, and it does it while they’re still standing there.
            </p>
          </div>
        </Container>
      </section>

      <section className="border-t border-line">
        <Container className="py-11 sm:py-16 lg:py-24">
          <h2 className={h2}>One ticket, three copies.</h2>
          <p className="mt-4 max-w-prose text-base leading-relaxed sm:text-lg sm:leading-relaxed text-bright">
            Like the pad in the truck, except the second copy answers back.
          </p>
          <div className="mt-10 grid gap-x-7 gap-y-12 lg:grid-cols-[1fr_1.12fr_1fr]">
            <div>
              <h3 className="font-display text-2xl font-bold text-bright">Pink is the foreman’s</h3>
              <p className="mb-5 mt-1 text-base leading-relaxed text-bright">
                A link on their phone. What, who and where, in about the time it takes to argue about it.
              </p>
              <Sheet copy="field">
                <dl className="space-y-2.5">
                  <Written label="What did they ask you to do?">{SAMPLE_EXTRA.request}</Written>
                  <Written label="Who asked?">{SAMPLE_EXTRA.askedBy}</Written>
                  <Written label="Hours, for the office only">{SAMPLE_EXTRA.labor}</Written>
                </dl>
              </Sheet>
            </div>
            <div className="lg:mt-14">
              <h3 className="font-display text-2xl font-bold text-bright">Canary goes to the GC</h3>
              <p className="mb-5 mt-1 text-base leading-relaxed text-bright">
                {asker} gets it as a text from your foreman, and answers on the spot. No account, no app.
              </p>
              <Sheet copy="gc">
                <p className="break-words text-base leading-relaxed">
                  {linkMessage({ ...SAMPLE_JOB, request: SAMPLE_EXTRA.request }, "")}
                </p>
                <div aria-hidden className="mt-4 space-y-2 text-center text-base font-semibold">
                  <p className="rounded bg-amber-fill px-4 py-3 text-on-amber">Yes, I asked for this</p>
                  <p className="rounded border border-fog/60 px-4 py-3">That’s not right</p>
                </div>
              </Sheet>
            </div>
            <div className="lg:mt-28">
              <h3 className="font-display text-2xl font-bold text-bright">White stays in the office</h3>
              <p className="mb-5 mt-1 text-base leading-relaxed text-bright">
                A change order ready to price, and a running count of what’s sent, approved and paid.
              </p>
              <Sheet>
                <p className="font-display text-xl font-bold leading-tight">Relocate 12 light fixtures, level 3</p>
                <p className="mt-3 flex items-baseline justify-between border-y border-line py-2 font-semibold">
                  Amount requested <span className="font-display text-xl font-bold">$1,850</span>
                </p>
                <div className="mt-4">
                  <AnswerStamp answer="confirmed" name={SAMPLE_EXTRA.askedBy} when={when(SAMPLE_ANSWERED_AT)} />
                </div>
              </Sheet>
            </div>
          </div>
        </Container>
      </section>

      <section className="border-t border-line bg-surface">
        <Container className="py-11 sm:py-16 lg:py-24">
          <h2 className={`${h2} max-w-[20ch]`}>What &ldquo;can you just&rdquo; costs you.</h2>
          <p className="mb-10 mt-4 max-w-prose text-base leading-relaxed sm:text-lg sm:leading-relaxed text-bright">
            Put in your own numbers. It’s only multiplication, and we don’t keep it.
          </p>
          <LeakCalculator />
        </Container>
      </section>

      <section className="border-t border-line">
        <Container className="grid gap-x-14 gap-y-8 py-16 lg:grid-cols-[1fr_1fr] lg:py-24">
          <h2 className={`${h2} max-w-[14ch]`}>A yes is not a signature.</h2>
          <div className="space-y-5 text-base leading-relaxed sm:text-lg sm:leading-relaxed text-bright">
            <p>
              A confirmation says who asked for the work, what they asked for, and when they said so. It doesn’t approve a
              price, and it doesn’t change the contract. The page tells the superintendent that too, which is why they’ll
              press the button.
            </p>
            <p>
              Your contract may still want written notice by a certain day. Send it. Now it has the superintendent’s own
              answer attached.
            </p>
          </div>
        </Container>
      </section>

      <section className="border-t border-line bg-canary text-on-amber">
        <Container className="flex flex-wrap items-center justify-between gap-x-10 gap-y-6 py-12 lg:py-16">
          <h2 className="max-w-[22ch] font-display text-3xl font-bold leading-tight sm:text-4xl">
            Somebody is about to say &ldquo;while you’re here.&rdquo;
          </h2>
          <Button href="/demo">Try the demo</Button>
        </Container>
      </section>
    </>
  );
}
