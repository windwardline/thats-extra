import { Container, SectionHeading } from "@/components/ui";
import { DemoForm } from "@/components/demo-form";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  path: "/demo",
  title: "Demo — That's Extra",
  description:
    "File a field report and watch it become a professional change request package.",
});

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ sample?: string }>;
}) {
  const { sample } = await searchParams;

  return (
    <Container className="py-16 lg:py-20">
      <div className="print-hidden">
        <SectionHeading
          as="h1"
          eyebrow="Live Demo"
          title="File the report. Keep the money."
          lede="Fill in the field report the way a foreman would, or load the sample job. AI drafts the change request on the spot."
        />
      </div>
      <div className="mt-12 max-w-3xl">
        <DemoForm initialSample={sample === "1"} />
      </div>
    </Container>
  );
}
