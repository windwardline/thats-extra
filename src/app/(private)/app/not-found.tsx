import type { Metadata } from "next";
import { PlainFrame } from "@/components/plain-frame";
import { Button } from "@/components/ui";

export const metadata: Metadata = { title: "Not found — That's Extra" };

export default function OfficeNotFound() {
  return (
    <PlainFrame title="There's nothing here.">
      <p className="mb-5 text-sm leading-relaxed text-bright">The address may be old or mistyped.</p>
      <Button href="/app">Go to your jobs</Button>
    </PlainFrame>
  );
}
