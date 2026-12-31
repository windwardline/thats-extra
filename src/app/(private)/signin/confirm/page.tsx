import type { Metadata } from "next";
import { ConfirmForm } from "@/app/(private)/signin/confirm/confirm-form";
import { SignInFrame } from "@/components/signin-frame";

export const metadata: Metadata = { title: "Sign in — That's Extra" };

export default function ConfirmPage() {
  return (
    <SignInFrame title="Sign in to That's Extra">
      <ConfirmForm />
    </SignInFrame>
  );
}
