import { Container, SectionHeading } from "@/components/ui";
import { HELP_EMAIL, helpMailto, pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/privacy",
  title: "What we keep: That’s Extra",
  description: "What That’s Extra stores, who can see it, and which companies handle it.",
});

const PARTS: [string, string[]][] = [
  [
    "If someone sent you a link to confirm",
    [
      "Your answer is kept with the name you typed, the time, your network address and your browser type, along with exactly what the page showed you. Opening the link is noted once.",
      "The company that sent it can see all of that. Nobody else using the site can. We don’t email or text you.",
    ],
  ],
  [
    "If you’re a foreman with a crew link",
    [
      "What you write is kept with the name you give. Your phone also remembers your name and anything you haven’t saved yet. That part stays on the phone.",
      "When you make a link, a cookie marks the phone so it can’t answer its own request.",
    ],
  ],
  [
    "If your office has an account",
    [
      "We keep your email address to let you in, your jobs and your records. One cookie keeps you signed in. Each company sees only its own.",
      "When you ask for a draft, the request and location are sent to an AI provider. Names, prices and answers are not, unless you typed them into the request.",
    ],
  ],
  [
    "If you tried the demo",
    [
      "What was asked for and where is sent to the AI provider to be worded. Nothing you type is saved here. To stop abuse we count drafts by network address, scrambled, and drop the count after about two days.",
    ],
  ],
  [
    "Who handles it",
    [
      "Vercel runs the site and Supabase stores the records. Resend sends the sign-in emails. Groq writes the drafts. If you email us, Apple runs the mailbox. There are no ads and no analytics.",
    ],
  ],
];

export default function PrivacyPage() {
  return (
    <Container className="py-10 lg:py-20">
      <SectionHeading as="h1" title="What we keep" lede="And who can see it." />
      <div className="mt-10 max-w-prose space-y-9">
        {PARTS.map(([title, body]) => (
          <section key={title}>
            <h2 className="font-display text-2xl font-bold leading-tight text-bright">{title}</h2>
            {body.map((text) => (
              <p key={text} className="mt-2 text-base leading-relaxed sm:text-lg sm:leading-relaxed text-bright">
                {text}
              </p>
            ))}
          </section>
        ))}
        <section>
          <h2 className="font-display text-2xl font-bold leading-tight text-bright">If you have a question</h2>
          <p className="mt-2 text-base leading-relaxed sm:text-lg sm:leading-relaxed text-bright">
            To ask about anything kept here, write to{" "}
            <a href={helpMailto("Help")} className="underline underline-offset-4">
              {HELP_EMAIL}
            </a>
            .
          </p>
        </section>
      </div>
    </Container>
  );
}
