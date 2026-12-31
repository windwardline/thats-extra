import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/app/(private)/signin/signin-form";
import { SignInFrame } from "@/components/signin-frame";
import { authConfig } from "@/lib/auth/config";
import { logFailure } from "@/lib/auth/log";
import { currentViewer } from "@/lib/auth/viewer";

export const metadata: Metadata = { title: "Sign in — That's Extra" };
export const dynamic = "force-dynamic";

export default async function SignInPage() {
  const viewer = await currentViewer().catch((err) => {
    logFailure("sign-in: page", err);
    return "unavailable" as const;
  });
  const available = authConfig() !== null && viewer !== "unavailable";
  if (viewer && viewer !== "unavailable") redirect(viewer.kind === "owner" ? "/owner" : "/app");
  return (
    <SignInFrame title="Sign in">
      {available ? (
        <SignInForm />
      ) : (
        <p className="text-sm leading-relaxed text-bright">
          Sign-in isn&apos;t working right now. Try again in a few minutes.
        </p>
      )}
    </SignInFrame>
  );
}
