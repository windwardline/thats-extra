import { formatWhen } from "@/lib/format";
import type { HistoryLine } from "@/lib/office/extras";
import { describe } from "@/lib/office/history";

/** "Dana Reyes, from the crew link, ". Nobody is named for an opening. */
function whoDid({ kind, who, whoKind }: HistoryLine): string {
  if (kind === "link_opened") return "";
  return whoKind === "gc" ? `${who}, from the link, ` : whoKind === "crew" ? `${who}, from the crew link, ` : `${who}, `;
}

/** What was done, by whom and when, oldest first. */
export function HistoryList({ lines, timeZone }: { lines: HistoryLine[]; timeZone: string }) {
  return (
    <ol className="mt-3 space-y-3">
      {lines.map((line) => (
        <li key={line.id} className="text-base text-bright">
          <span className="break-words">{describe(line)}</span>
          <span className="block break-words text-sm text-fog">
            {whoDid(line)}
            {formatWhen(line.at, timeZone)}
          </span>
        </li>
      ))}
    </ol>
  );
}
