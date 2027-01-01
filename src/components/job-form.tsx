"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { buttonPrimary, inputClass, labelClass } from "@/components/ui";
import { useSave } from "@/components/use-save";
import type { FormState } from "@/lib/forms";
import type { Gc } from "@/lib/office/gcs";
import type { JobInput } from "@/lib/office/jobs";
import { TIME_ZONES, TRADE_LABELS, zoneLabel } from "@/lib/office/labels";

const noChanges = () => () => {};
const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Adds a job, or corrects `job`. */
export function JobForm({
  action,
  gcs,
  button,
  job: latest,
}: {
  action: (data: FormData) => Promise<FormState>;
  gcs: Gc[];
  button: string;
  job?: JobInput;
}) {
  // `action` carries the details this form was opened with. Correcting the GC's
  // name refreshes the page, and a newer copy would hide someone else's change.
  const [save] = useState(() => action);
  const [job] = useState(latest);
  const { state, pending, onSubmit } = useSave(save);
  const [gcId, setGcId] = useState(job?.gcId ?? (gcs.length ? "" : "new"));
  const [picked, setPicked] = useState(job?.timeZone);
  // The server cannot know the browser's zone, so it is filled in on arrival.
  const local = useSyncExternalStore(noChanges, browserZone, () => "");
  const zone = picked ?? local;
  const zones = zone && !(zone in TIME_ZONES) ? [...Object.keys(TIME_ZONES), zone] : Object.keys(TIME_ZONES);

  const failed = state && "error" in state ? state : null;
  const wiring = (name: string) => ({
    id: name,
    name,
    className: inputClass,
    "aria-invalid": failed?.field === name || undefined,
    "aria-describedby": failed?.field === name ? `${name}-error` : undefined,
  });
  const field = (name: string, label: string, control: ReactNode) => (
    <div>
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      {control}
      {failed?.field === name ? (
        <p id={`${name}-error`} className="mt-1.5 text-sm text-bright">
          {failed.error}
        </p>
      ) : null}
    </div>
  );

  return (
    <form onSubmit={onSubmit} method="post" noValidate autoComplete="off" className="max-w-xl space-y-5">
      {field("name", "Job name", <input {...wiring("name")} defaultValue={job?.name} maxLength={120} autoComplete="off" />)}
      {gcs.length
        ? field(
            "gcId",
            "General contractor",
            <select {...wiring("gcId")} value={gcId} onChange={(e) => setGcId(e.target.value)}>
              <option value="">Choose one</option>
              {gcs.map((gc) => (
                <option key={gc.id} value={gc.id}>
                  {gc.name}
                </option>
              ))}
              <option value="new">Add a new one</option>
            </select>,
          )
        : <input type="hidden" name="gcId" value="new" />}
      {gcId === "new"
        ? field(
            "gcName",
            gcs.length ? "New general contractor" : "General contractor",
            <input {...wiring("gcName")} maxLength={120} autoComplete="off" />,
          )
        : null}
      {field(
        "trade",
        "Trade",
        <select {...wiring("trade")} defaultValue={job?.trade ?? "electrical"}>
          {Object.entries(TRADE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>,
      )}
      {field(
        "timeZone",
        "Time zone",
        <select {...wiring("timeZone")} value={zone} onChange={(e) => setPicked(e.target.value)}>
          {zone ? null : <option value="">Choose one</option>}
          {zones.map((value) => (
            <option key={value} value={value}>
              {zoneLabel(value)}
            </option>
          ))}
        </select>,
      )}
      {field(
        "noticeDays",
        "Days you have to give written notice (optional)",
        <>
          <input
            {...wiring("noticeDays")}
            defaultValue={job?.noticeDays ?? ""}
            inputMode="numeric"
            maxLength={3}
            autoComplete="off"
            className={`${inputClass} max-w-24`}
          />
          <p className="mt-1.5 text-sm leading-relaxed text-fog">
            From your subcontract. Each extra then shows the day its notice is due, counted from the day it was logged.
          </p>
        </>,
      )}
      <button type="submit" disabled={pending} className={`${buttonPrimary} min-h-11 px-5 text-sm font-semibold`}>
        {pending ? "Saving" : button}
      </button>
      <p role="status" className="text-sm leading-relaxed text-bright">
        {failed && !failed.field ? failed.error : null}
      </p>
    </form>
  );
}
