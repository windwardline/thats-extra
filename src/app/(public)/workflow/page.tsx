import { Button, Card, Container, SectionHeading } from "@/components/ui";
import { Reveal } from "@/components/reveal";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/workflow",
  title: "How It Works — That's Extra",
  description:
    "Three steps from a jobsite request to a change request: the foreman reports it, AI drafts it, you review and send it.",
});

const STEPS = [
  {
    title: "The foreman files a field report",
    goesIn: "What changed, who asked, the labor, the material, and what it does to the schedule.",
    comesOut: "One complete record, written while the work is still in front of them.",
  },
  {
    title: "AI drafts the change request",
    goesIn: "The field report, exactly as written.",
    comesOut: "A formal change request and a cover email, drawn from that report.",
  },
  {
    title: "You review it and send it",
    goesIn: "The draft, plus whatever only you know about the job.",
    comesOut: "A change request you have read, ready to copy, print or save as a PDF.",
  },
];

export default function WorkflowPage() {
  return (
    <>
      <section className="border-b border-line">
        <Container className="py-12 lg:py-20">
          <SectionHeading
            as="h1"
            eyebrow="How It Works"
            title="What happens after “can you just.”"
            lede="The foreman reports it and AI drafts it. You decide what goes out."
          />
        </Container>
      </section>

      <section>
        <Container className="py-12 lg:py-20">
          <ol className="space-y-6">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <Reveal>
                  <Card>
                    <h2 className="flex items-baseline gap-4 font-display text-lg font-semibold text-bright">
                      <span aria-hidden className="font-utility text-xs font-normal text-fog">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      {step.title}
                    </h2>
                    <dl className="mt-5 grid gap-5 sm:grid-cols-2">
                      <div>
                        <dt className="font-utility text-xs uppercase tracking-wider text-amber">
                          What goes in
                        </dt>
                        <dd className="mt-1.5 text-sm leading-relaxed text-bright">{step.goesIn}</dd>
                      </div>
                      <div>
                        <dt className="font-utility text-xs uppercase tracking-wider text-amber">
                          What comes out
                        </dt>
                        <dd className="mt-1.5 text-sm leading-relaxed text-bright">
                          {step.comesOut}
                        </dd>
                      </div>
                    </dl>
                  </Card>
                </Reveal>
              </li>
            ))}
          </ol>

          <div className="mt-10 max-w-2xl rounded-lg border border-line bg-surface p-5">
            <h2 className="font-display text-base font-semibold text-bright">What the demo does</h2>
            <p className="mt-2 text-sm leading-relaxed text-fog">
              The demo runs the drafting step. It doesn&apos;t save your report or email it to anyone.
              The report does go to an outside AI provider for drafting, so use example details.
            </p>
            <div className="mt-5">
              <Button href="/demo">Try the demo</Button>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
