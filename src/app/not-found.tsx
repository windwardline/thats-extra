import type { Metadata } from "next";
import PublicLayout from "@/app/(public)/layout";
import { Button, Container, SectionHeading } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found — That's Extra" };

export default function NotFound() {
  return (
    <PublicLayout>
      <Container className="py-16 sm:py-24">
        <SectionHeading as="h1" title="There's no page here." lede="The address may be old or mistyped." />
        <div className="mt-6">
          <Button href="/">Go to the home page</Button>
        </div>
      </Container>
    </PublicLayout>
  );
}
