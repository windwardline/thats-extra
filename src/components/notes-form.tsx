"use client";

import { useState } from "react";
import { RecordForm } from "@/components/record-form";
import { LIMITS, type NotesInput } from "@/lib/extras/extras-shared";
import type { FormState } from "@/lib/forms";

/**
 * An extra's job notes. Other buttons on the page refresh it, so the notes this
 * form was opened with are kept here: a newer copy would hide that someone else
 * had changed them.
 */
export function NotesForm({
  notes,
  save,
}: {
  notes: NotesInput;
  save: (seen: NotesInput, data: FormData) => Promise<FormState>;
}) {
  const [seen, setSeen] = useState(notes);
  async function keep(data: FormData): Promise<FormState> {
    const answer = await save(seen, data);
    if (answer && "done" in answer) {
      setSeen({ labor: String(data.get("labor")), material: String(data.get("material")), started: data.get("started") === "on" });
    }
    return answer;
  }
  return (
    <RecordForm
      action={keep}
      button="Save notes"
      keep
      fields={[
        { name: "labor", label: "Crew and hours", kind: "lines", rows: 2, value: notes.labor, maxLength: LIMITS.labor },
        { name: "material", label: "Material", kind: "lines", rows: 2, value: notes.material, maxLength: LIMITS.material },
        { name: "started", label: "Work has started", kind: "check", value: notes.started ? "on" : "" },
      ]}
    />
  );
}
