import type { Metadata } from "next";
import { ConfirmForm } from "@/app/(private)/signin/confirm/confirm-form";
import { PlainFrame } from "@/components/plain-frame";

export const metadata: Metadata = { title: "Sign in — That's Extra" };

export default function ConfirmPage() {
  return (
    <PlainFrame title="Sign in to That's Extra">
      <ConfirmForm />
    </PlainFrame>
  );
}
