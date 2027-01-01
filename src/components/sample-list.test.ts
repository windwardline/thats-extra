import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SampleList } from "@/components/sample-list";

it("ends the demo on a list where no sample extra has missed its notice", () => {
  const mine = {
    request: "Move 12 lights", askedBy: "Tom", status: "confirmed" as const, answeredName: "Tom",
    createdAt: new Date("2027-01-04T17:00:00Z"), priced: 185_000,
  };
  const html = renderToStaticMarkup(createElement(SampleList, { mine }));
  expect(html).toContain("Move 12 lights");
  expect(html).toContain("Notice due Jan 6");
  expect(html).not.toContain("Notice was due");
});
