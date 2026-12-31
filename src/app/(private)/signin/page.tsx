import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignInForm } from "@/app/(private)/signin/signin-form";
import { PlainFrame } from "@/components/plain-frame";
import { authConfig } from "@/lib/auth/config";
import { logFailure } from "@/lib/auth/log";
import { currentViewer } from "@/lib/auth/viewer";

export const metadata: Metadata = { title: "Sign in: That’s Extra" };

export default async function SignInPage() {
  const viewer = await currentViewer().catch((err) => {
    logFailure("sign-in: page", err);
    return "unavailable" as const;
  });
  const available = authConfig() !== null && viewer !== "unavailable";
  if (viewer && viewer !== "unavailable") redirect(viewer.kind === "owner" ? "/owner" : "/app");
  return (
    <PlainFrame title="Sign in">
      {available ? (
        <>
          <SignInForm />
          <p className="mt-6 border-t border-line pt-5 text-sm leading-relaxed text-fog">
            Accounts are by invitation for now.{" "}
            <Link href="/demo" className="text-bright underline underline-offset-4">
              Try the demo
            </Link>{" "}
            instead. It uses the same screens.
          </p>
        </>
      ) : (
        <p className="text-sm leading-relaxed text-bright">
          Sign-in isn’t working right now. Try again in a few minutes.
        </p>
      )}
    </PlainFrame>
  );
}
