import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ExtraList, type ListedExtra } from "@/components/extra-list";

const at = new Date("2027-01-04T17:00:00Z");
const extra = (over: Partial<ListedExtra>): ListedExtra => ({
  id: "1", number: 1, request: "Add two receptacles", askedBy: "Tom", answeredName: "Tom", status: "confirmed",
  createdAt: at, linkMadeAt: at, linkExpiresAt: null, openedAt: at, timeZone: "UTC", noticeDays: null, noticeSentOn: null,
  priced: 700_000, billing: null, submitted: 600_000, approved: 500_000, paid: 50_000, ...over,
});
const row = (over: Partial<ListedExtra>) => renderToStaticMarkup(createElement(ExtraList, { extras: [extra(over)], now: at }));

it.each<[ListedExtra["billing"], string, string]>([
  [null, "$7,000", "Priced"],
  ["submitted", "$6,000", "Submitted"],
  ["approved", "$5,000", "Approved"],
  ["rejected", "$6,000", "Rejected"],
  ["paid", "$500", "Paid"],
])("shows the amount that belongs to its label: %s", (billing, amount, label) => {
  const words = row({ billing }).split(/<[^>]*>/).filter(Boolean);
  expect(words[words.indexOf(amount) + 1]).toBe(label);
});

it("shows a notice date beside the other work, not in place of it", () => {
  const html = row({ status: "disputed", noticeDays: 2 });
  expect(html).toContain("Notice due Jan 6");
  expect(html).toContain("Correct the request");
});
