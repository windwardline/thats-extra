"use client";

import { useEffect, useRef, useState } from "react";
import { ConfirmTicket, type AnswerGiven } from "@/components/confirm-ticket";
import { LogExtraForm } from "@/components/log-extra-form";
import { OrderDocument } from "@/components/order-document";
import { PrintButton } from "@/components/print-button";
import { SampleList } from "@/components/sample-list";
import { Sheet } from "@/components/ticket";
import { buttonGhost, buttonPrimary, inputClass, labelClass } from "@/components/ui";
import { saveOnce } from "@/components/use-save";
import { draftFromTemplate, type Draft } from "@/lib/draft-template";
import { STATEMENT, type ExtraInput } from "@/lib/extras/extras-shared";
import { firstName, linkMessage } from "@/lib/format";
import { readDollars } from "@/lib/money";
import { SAMPLE_EXTRA, SAMPLE_JOB, toShown } from "@/lib/sample";

type Logged = { extra: ExtraInput; at: string };
type Stage = "foreman" | "text" | "gc" | "office";

const COPIES = [
  { who: "Foreman", paper: "bg-pink", stages: ["foreman", "text"] },
  { who: "Superintendent", paper: "bg-canary", stages: ["gc"] },
  { who: "Office", paper: "bg-paper", stages: ["office"] },
] as const;

const big = "min-h-12 w-full px-5 text-base font-semibold sm:w-auto";

/**
 * The whole job in three parts, all played by the visitor, on the same screens
 * the product uses. Only the wording of the change order leaves the browser.
 */
export function DemoPlay({
  draft,
}: {
  draft: (input: { request: string; location: string }) => Promise<Draft | null>;
}) {
  const [stage, setStage] = useState<Stage>("foreman");
  const [logged, setLogged] = useState<Logged | null>(null);
  const [answer, setAnswer] = useState<AnswerGiven | null>(null);
  const [wording, setWording] = useState<Draft | null>(null);
  const [amount, setAmount] = useState("1,850");
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const run = useRef(0);

  // A new step can start a moment before its extra is here, with no heading yet.
  const ready = stage === "foreman" || !!logged;

  useEffect(() => {
    if (!moved.current || !ready) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("section")?.scrollIntoView({ block: "start" });
  }, [stage, ready]);

  function go(next: Stage) {
    moved.current = true;
    setStage(next);
  }

  async function log(form: FormData) {
    const text = (name: string) => String(form.get(name) ?? "").trim();
    if (!text("request")) return { field: "request", error: "Write what they asked you to do." };
    if (!text("askedBy")) return { field: "askedBy", error: "Write the name of the person who asked." };
    if (!text("loggedBy")) return { field: "loggedBy", error: "Write your name." };
    setLogged({
      at: new Date().toISOString(),
      extra: {
        request: text("request"),
        askedBy: text("askedBy"),
        location: text("location"),
        loggedBy: text("loggedBy"),
        labor: text("labor"),
        material: text("material"),
        started: form.get("started") === "on",
      },
    });
    return null;
  }

  async function open({ extra }: Logged) {
    setWording(null);
    go("office");
    const mine = ++run.current;
    const written = await saveOnce(async () => ({ draft: await draft({ request: extra.request, location: extra.location }) }));
    // The visitor may have started again while this was being written.
    if (mine !== run.current) return;
    const found = "draft" in written ? written.draft : null;
    setWording(found ?? { ...draftFromTemplate(extra), source: "template" });
  }

  function restart(keep: boolean) {
    run.current += 1;
    if (!keep) setLogged(null);
    setAnswer(null);
    setWording(null);
    go("foreman");
  }

  const title = (text: string) => (
    <h2 ref={heading} tabIndex={-1} className="font-display text-3xl font-bold leading-tight text-bright outline-none sm:text-4xl">
      {text}
    </h2>
  );
  const lead = "mt-2 max-w-prose text-base leading-relaxed sm:text-lg sm:leading-relaxed text-bright";
  const asker = logged ? firstName(logged.extra.askedBy) : "Tom";

  return (
    <section className="scroll-mt-4">
      <ol className="print-hidden mb-8 flex gap-1 sm:gap-1.5" aria-label="Whose turn it is">
        {COPIES.map(({ who, paper, stages }, i) => {
          const on = (stages as readonly string[]).includes(stage);
          return (
            <li
              key={who}
              aria-current={on ? "step" : undefined}
              className={`flex-auto rounded-t-[3px] border-b-4 px-2 py-2 text-center text-sm text-on-amber sm:flex-none sm:px-5 sm:text-base ${paper} ${on ? "border-amber-fill font-semibold" : "border-transparent"}`}
            >
              {i + 1}. {who}
            </li>
          );
        })}
      </ol>

      {stage === "foreman" ? (
        <div className="grid items-start gap-8 lg:grid-cols-[1fr_30rem] lg:grid-rows-[auto_1fr] lg:gap-x-14">
          <div>
            {title("You’re the foreman.")}
            <p className={lead}>
              Tom Brandt runs the job for the GC. He just walked over: &ldquo;Can you just move those lights to line up with the
              new grid?&rdquo;
            </p>
            <p className={lead}>Write it down before anyone gets the lift out. We filled it in for you. Change whatever you like.</p>
          </div>
          <div className="lg:row-span-2">
          <Sheet copy="field">
            <LogExtraForm
              key={logged?.at ?? "sample"}
              action={log}
              button="Save it"
              start={logged?.extra ?? SAMPLE_EXTRA}
              onSaved={() => go("text")}
              brief
            />
          </Sheet>
          </div>
          <p className="max-w-prose text-sm leading-relaxed text-fog lg:self-start">
            Use made-up details. What was asked for, and where, goes to Groq, an AI provider, to word the change order. Nothing
            you type here is saved, and nobody gets a text.
          </p>
        </div>
      ) : null}

      {stage === "text" && logged ? (
        <div className="max-w-xl">
          {title(`${asker} gets this text.`)}
          <p className={lead}>It goes from your own phone, like any other text. {asker} doesn’t need an account or an app.</p>
          <p className="mt-6 max-w-md break-words rounded-2xl rounded-bl-sm bg-surface px-4 py-3 text-base leading-relaxed text-bright">
            {linkMessage({ ...SAMPLE_JOB, request: logged.extra.request }, "")}
            <span className="underline">thats-extra.windwardline.com/c/…</span>
          </p>
          <button type="button" onClick={() => go("gc")} className={`${buttonPrimary} ${big} mt-6`}>
            Open it on {asker}’s phone
          </button>
        </div>
      ) : null}

      {stage === "gc" && logged ? (
        <div className="grid items-start gap-8 lg:grid-cols-[1fr_30rem] lg:gap-14">
          <div>
            {title(answer ? (answer.answer === "confirmed" ? `${asker} said yes.` : `${asker} said no.`) : `Now you’re ${asker}.`)}
            <p className={lead}>
              {answer
                ? "The answer is on your office’s list already."
                : `This is the whole page. Type ${asker}’s name, then say yes or say what’s wrong.`}
            </p>
          </div>
          <ConfirmTicket
            heading="h2"
            shown={toShown(logged.extra, logged.at, STATEMENT)}
            demo
            next={
              <button type="button" onClick={() => open(logged)} className={`${buttonPrimary} ${big} mt-5`}>
                See what the office gets
              </button>
            }
            onAnswer={async ({ answer: given, name, reason }) => {
              if (!name.trim()) return { field: "name", error: "Write your name." };
              if (given === "disputed" && !reason.trim()) {
                return { field: "reason", error: "Write what’s not right, even a few words." };
              }
              const receipt = { answer: given, name: name.trim(), at: new Date().toISOString(), reason: reason.trim() || null };
              setAnswer(receipt);
              return { receipt };
            }}
          />
        </div>
      ) : null}

      {stage === "office" && logged && answer ? (
        <>
        <div className="grid items-start gap-8 lg:grid-cols-[1fr_40rem] lg:gap-12">
          <div className="print-hidden">
            {title(answer.answer === "confirmed" ? "The change order is written." : `${asker} says that’s not right.`)}
            {answer.answer === "confirmed" ? (
              <p className={lead}>
                Put a price on it and send it. {asker}’s answer is printed at the bottom from the record. Your office
                can’t type over it.
              </p>
            ) : (
              <>
                <p className={lead}>
                  You found out today, before the work, and not at the end of the job. Correct the request and send it again.
                  Both versions stay in the history.
                </p>
                <button type="button" onClick={() => restart(true)} className={`${buttonPrimary} ${big} mt-5`}>
                  Correct it and send again
                </button>
              </>
            )}
            <div className="mt-6 max-w-60">
              <label htmlFor="demo-amount" className={labelClass}>
                Amount
              </label>
              <input
                id="demo-amount"
                inputMode="decimal"
                value={amount}
                maxLength={14}
                onChange={(e) => setAmount(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <PrintButton />
              <button type="button" onClick={() => restart(false)} className={`${buttonGhost} min-h-11 px-4 text-sm font-semibold`}>
                Start over
              </button>
            </div>
            <p role="status" className="mt-5 max-w-prose text-sm leading-relaxed text-fog">
              {wording
                ? wording.source === "ai"
                  ? "AI wrote the title and the description of the work from the foreman’s note. Everything else is the record."
                  : "This one was filled in from the foreman’s note word for word, without AI."
                : "Writing the description of the work."}
            </p>
          </div>
          <OrderDocument
            company={SAMPLE_JOB.company}
            gc={SAMPLE_JOB.gc}
            job={SAMPLE_JOB.job}
            number={SAMPLE_JOB.number}
            date={new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: SAMPLE_JOB.timeZone }).format(new Date(answer.at))}
            timeZone={SAMPLE_JOB.timeZone}
            order={{
              title: wording?.title ?? "…",
              scope: wording?.scope ?? "…",
              labor: logged.extra.labor,
              material: logged.extra.material,
              schedule: "",
              cents: readDollars(amount),
            }}
            record={{ request: logged.extra.request, askedBy: logged.extra.askedBy, loggedBy: logged.extra.loggedBy, loggedAt: logged.at, answer }}
          />
        </div>
        <SampleList
          mine={{
            request: logged.extra.request,
            askedBy: logged.extra.askedBy,
            status: answer.answer,
            answeredName: answer.name,
            createdAt: new Date(logged.at),
            priced: readDollars(amount),
          }}
        />
        </>
      ) : null}
    </section>
  );
}
