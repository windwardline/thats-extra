import { draftForDemo } from "@/app/(public)/demo/actions";
import { DemoPlay } from "@/components/demo-play";
import { Container } from "@/components/ui";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/demo",
  title: "Demo: That’s Extra",
  description: "Play the foreman, the superintendent and the office on one sample job, and finish with a change order.",
});

export default function DemoPage() {
  return (
    <Container className="py-8 lg:py-14">
      <h1 className="print-hidden mb-6 text-base text-fog">Demo: one extra, from the ask to the change order</h1>
      <DemoPlay draft={draftForDemo} />
    </Container>
  );
}
