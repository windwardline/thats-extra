"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CopyButton } from "@/components/copy-button";
import { Qr } from "@/components/qr";
import { buttonGhost, buttonPrimary } from "@/components/ui";
import { firstName } from "@/lib/format";

const never = () => () => {};
const size = "min-h-12 w-full px-5 text-base font-semibold";

/** The link is out of the office's hands from here: text it, or have it scanned. */
export function SendPanel({
  link,
  message,
  askedBy,
  again,
  onDone,
}: {
  link: string;
  message: string;
  askedBy: string;
  /** It takes the place of a link made earlier. */
  again?: boolean;
  onDone?: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [scan, setScan] = useState(false);
  const canShare = useSyncExternalStore(never, () => typeof navigator.share === "function", () => false);
  // A computer has no one to text from, so there the message to copy leads.
  const phone = useSyncExternalStore(never, () => matchMedia("(pointer: coarse)").matches, () => true);
  const name = firstName(askedBy);
  const text = phone ? buttonPrimary : buttonGhost;
  const copy = (
    <div className="mt-4 rounded border border-line p-3">
      <p className="mb-2 break-words text-sm leading-relaxed text-bright">{message}</p>
      <CopyButton text={message} label="the message" />
    </div>
  );
  useEffect(() => {
    heading.current?.focus();
  }, []);

  async function share() {
    try {
      await navigator.share({ text: message });
    } catch {
      // Closing the share sheet lands here too. The other two ways are below.
    }
  }

  return (
    <div className="rounded border-2 border-bright bg-surface p-4 sm:p-5">
      <h2 ref={heading} tabIndex={-1} className="font-display text-2xl font-bold leading-tight text-bright outline-none">
        {again ? `Here’s a new link for ${name}.` : `Saved. Now get ${name}’s answer.`}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-fog">{again ? "The one before it has stopped. " : null}
        {phone ? "It isn’t sent yet." : `It isn’t sent yet. Copy this and text or email it to ${name}.`} The link works for 30 days.</p>
      {phone ? null : copy}
      <div className="mt-4 space-y-2">
        {canShare ? (
          <button type="button" onClick={share} className={`${text} ${size}`}>
            Text it to {name}
          </button>
        ) : (
          <a href={`sms:?&body=${encodeURIComponent(message)}`} className={`${text} ${size}`}>
            Text it to {name}
          </a>
        )}
        <button type="button" aria-expanded={scan} onClick={() => setScan(!scan)} className={`${buttonGhost} ${size}`}>
          {scan ? "Hide the code" : `${name} is here: show a code to scan`}
        </button>
      </div>
      {scan ? (
        <div className="mt-4 flex justify-center">
          <Qr text={link} label={`QR code. ${name} scans it with their own phone to open the confirmation page.`} />
        </div>
      ) : null}
      {phone ? copy : null}
      {onDone ? (
        <button type="button" onClick={onDone} className="mt-3 min-h-11 text-base font-semibold text-bright underline underline-offset-4">
          Done
        </button>
      ) : null}
    </div>
  );
}
