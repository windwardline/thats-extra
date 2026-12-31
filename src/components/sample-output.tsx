import type { ChangeRequestPackage, GenerateResponse } from "@/lib/schema";
import { Badge } from "@/components/ui";
import { CopyButton } from "@/components/copy-button";

type Section = { key: keyof ChangeRequestPackage; label: string; mono?: boolean };

const LETTER: Section = { key: "customerFacingRequest", label: "Customer-Facing Change Request" };

/** What gets sent comes first. The rest supports it. */
const SECTIONS: Section[] = [
  LETTER,
  { key: "emailDraft", label: "Email Draft to the Project Manager", mono: true },
  { key: "executiveSummary", label: "Executive Summary" },
  { key: "existingCondition", label: "Existing Condition" },
  { key: "requestedChange", label: "Requested Change" },
  { key: "laborImpact", label: "Labor Impact" },
  { key: "materialImpact", label: "Material Impact" },
  { key: "scheduleImpact", label: "Schedule Impact" },
  { key: "recommendedNextStep", label: "Recommended Next Step" },
];

/**
 * Shared component: renders server-side on the landing page and inside the
 * client demo form. Only CopyButton is a client island.
 */
export function SampleOutput({
  pkg,
  source,
  letterOnly = false,
}: {
  pkg: ChangeRequestPackage;
  source: GenerateResponse["source"];
  letterOnly?: boolean;
}) {
  return (
    <div className="print-reset break-words rounded-lg border border-line bg-surface">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-6">
        <div className="min-w-0">
          <p className="font-utility text-xs uppercase tracking-[0.2em] text-fog">
            Change Request Package
          </p>
          <h3 className="mt-2 font-display text-lg font-semibold text-bright">{pkg.title}</h3>
          {source === "sample" ? (
            <p className="mt-2 text-xs text-fog">
              This one was built from a fixed template, not by AI.
            </p>
          ) : null}
        </div>
        {source === "groq" ? (
          <Badge tone="amber">Live AI</Badge>
        ) : (
          <Badge>Sample Mode</Badge>
        )}
      </div>
      <dl className="divide-y divide-line">
        {(letterOnly ? [LETTER] : SECTIONS).map((section) => (
          <div key={section.key} className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <dt className="min-w-0 font-utility text-xs uppercase tracking-wider text-amber">
                {section.label}
              </dt>
              <CopyButton text={pkg[section.key]} label={section.label} />
            </div>
            <dd
              className={`mt-3 whitespace-pre-line text-sm leading-relaxed text-bright ${
                section.mono ? "font-utility text-[0.8125rem]" : ""
              }`}
            >
              {pkg[section.key]}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
