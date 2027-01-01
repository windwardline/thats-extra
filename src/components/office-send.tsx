"use client";

import { useState, useTransition } from "react";
import { SendPanel } from "@/components/send-panel";
import { buttonPrimary } from "@/components/ui";
import { saveOnce } from "@/components/use-save";
import { LOST_LINK, type SendAnswer } from "@/lib/forms";

/** Makes the superintendent's link from the office. */
export function OfficeSend({ make, again }: { make: () => Promise<SendAnswer>; again: boolean }) {
  const [answer, setAnswer] = useState<SendAnswer>(null);
  const [pending, start] = useTransition();
  // Read when the button is pressed: by the time the link shows, `again` is true.
  const [replaced, setReplaced] = useState(false);
  if (answer && "sent" in answer) {
    const { link, message, askedBy } = answer.sent;
    return <SendPanel key={link} link={link} message={message} askedBy={askedBy} again={replaced} onDone={() => setAnswer(null)} />;
  }
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setReplaced(again);
          start(async () => setAnswer(await saveOnce(make, again ? LOST_LINK : undefined)));
        }}
        className={`${buttonPrimary} min-h-11 px-5 text-base font-semibold`}
      >
        {pending ? "Making it" : again ? "Make a new link" : "Get the confirmation link"}
      </button>
      {again ? <p className="mt-2 text-sm text-fog">A new link stops the one before it.</p> : null}
      <p role="status" className="mt-2 text-sm text-bright empty:hidden">
        {answer && "error" in answer ? answer.error : null}
      </p>
    </div>
  );
}
