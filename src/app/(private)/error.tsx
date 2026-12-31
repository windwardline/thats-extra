"use client";

import { PlainFrame } from "@/components/plain-frame";
import { buttonPrimary } from "@/components/ui";

export default function PrivateError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <PlainFrame title="This page isn't working right now.">
      <p className="text-sm leading-relaxed text-bright">Try again in a few minutes.</p>
      <button type="button" onClick={() => retry()} className={`${buttonPrimary} mt-4 min-h-11 w-full px-5 text-sm font-semibold`}>
        Try again
      </button>
    </PlainFrame>
  );
}
