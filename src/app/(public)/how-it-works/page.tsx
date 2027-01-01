import type { ReactNode } from "react";
import { Button, Container, SectionHeading } from "@/components/ui";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/how-it-works",
  title: "How it works: That’s Extra",
  description:
    "What the foreman, the superintendent and the office each do, what a confirmation means, and what is kept with it.",
});

const STEPS: { who: string; paper: string; title: string; body: ReactNode }[] = [
  {
    who: "Office",
    paper: "",
    title: "Set up the job once",
    body: "Name the job and the GC, and the days your contract gives you for written notice. You get one link for that job. Text it to your foreman, or have them scan it. It works until you replace it or close the job.",
  },
  {
    who: "Foreman",
    paper: "sheet-pink",
    title: "Write it down on the spot",
    body: "What was asked for, who asked, and where. Hours and material if you know them, which your office uses to price it. If the signal drops, what you typed is still on the phone.",
  },
  {
    who: "Foreman",
    paper: "sheet-pink",
    title: "Send it to the person who asked",
    body: "The text is written for you and goes from your own phone. If they’re standing next to you, show them a code to scan.",
  },
  {
    who: "Superintendent",
    paper: "sheet-canary",
    title: "Answer it",
    body: "One page with what was written down. They type their name and press one of two buttons: “Yes, I asked for this” or “That’s not right.” The same link keeps their receipt.",
  },
  {
    who: "Office",
    paper: "",
    title: "Write the change order and follow the money",
    body: "AI drafts the title and the description of the work. You check them, set the price, then print it or save a PDF. Record what was submitted, approved and paid, and download all of it as a spreadsheet.",
  },
];

const QUESTIONS: [string, ReactNode][] = [
  [
    "Is a confirmation an approval?",
    "No. It records who asked for the work, what they asked for and when they answered. It does not approve a price or change your contract, and the page says so above the button.",
  ],
  [
    "What if they never answer?",
    "It stays on your list, with whether the link has been opened. After a day unopened, or two days opened with no answer, it joins the list of what needs you. Make a new link whenever you like. You can print the change order either way, and it says they haven’t answered.",
  ],
  [
    "Does this count as written notice?",
    "That depends on your contract, so send the notice it asks for. Enter the number of days it allows on the job. Each extra then shows the day notice is due, and comes to the top of your list three days before. It stays there until you enter the day you sent notice, or the GC approves the extra.",
  ],
  [
    "What if they say it’s not right?",
    "They tell you why, and you see it. Correct the request and send it again. The first version, its answer and the reason all stay in the history.",
  ],
  [
    "Couldn’t the foreman just press yes?",
    "The phone that made the link can’t answer it. That stops mistakes, not a determined liar. We don’t check anyone’s identity. We keep the name they typed, the time, the network address and the browser, and we show you all of it.",
  ],
  [
    "Can a record be changed later?",
    "A correction makes a new version, and it needs a new answer. The old wording stays. Void an extra and it’s crossed out with your reason, still there. The history has no edit button and no delete button.",
  ],
  [
    "What does the AI do?",
    "It words the title and the description of the work, from the note. A draft with a number, a price or a claim of approval that isn’t in the note gets thrown away, and the note is used as written. Who asked and what they answered never go through it.",
  ],
  [
    "Can my company use it?",
    "Accounts are by invitation for now. The demo is open to anyone, and it uses the same screens.",
  ],
];

export default function HowItWorksPage() {
  return (
    <>
      <Container className="py-10 lg:py-20">
        <SectionHeading
          as="h1"
          title="How it works"
          lede="Only the office has an account. The foreman and the superintendent each get a link."
        />
        <ol className="mt-10 max-w-4xl lg:mt-14">
          {STEPS.map((step) => (
            <li key={step.title} className="grid gap-x-10 gap-y-2 border-t border-line py-6 sm:grid-cols-[9.5rem_1fr]">
              <p>
                <span className={`sheet inline-block px-3 py-1 text-sm font-medium ${step.paper}`}>{step.who}</span>
              </p>
              <div>
                <h2 className="font-display text-2xl font-bold leading-tight text-bright">{step.title}</h2>
                <p className="mt-1.5 max-w-prose text-base leading-relaxed sm:text-lg sm:leading-relaxed text-bright">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-4">
          <Button href="/demo">Try the demo</Button>
        </div>
      </Container>

      <section className="border-t border-line bg-surface">
        <Container className="grid gap-x-14 gap-y-8 py-14 lg:grid-cols-[18rem_1fr] lg:py-20">
          <h2 className="font-display text-4xl font-bold leading-[1.05] text-bright">What subs ask</h2>
          <dl className="space-y-8">
            {QUESTIONS.map(([question, answer]) => (
              <div key={question}>
                <dt className="font-display text-xl font-bold text-bright">{question}</dt>
                <dd className="mt-1.5 max-w-prose text-base leading-relaxed sm:text-lg sm:leading-relaxed text-bright">{answer}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>
    </>
  );
}
