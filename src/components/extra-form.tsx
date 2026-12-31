"use client";

import { LogExtraForm } from "@/components/log-extra-form";
import type { FormState, SendAnswer } from "@/lib/forms";

/** The foreman's form, used from the office. Saving leads to the extra's page. */
export function ExtraForm({ action, button }: { action: (data: FormData) => Promise<FormState>; button: string }) {
  return (
    <div className="max-w-xl">
      <LogExtraForm action={action as (data: FormData) => Promise<SendAnswer>} button={button} onSaved={() => {}} />
    </div>
  );
}
