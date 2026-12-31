import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "@/app/page";
import WorkflowPage from "@/app/workflow/page";

// Things this site does not do, and plumbing a visitor has no use for.
const BANNED = [
  /zapier/i, /groq/i, /gpt-oss/i, /API_KEY/, /WEBHOOK/, /google (doc|sheet)/i, /resend/i,
  /recovered revenue/i, /stored record/i, /in their inbox/i, /two minutes/i, /ninety seconds/i,
];

describe("public claims", () => {
  it.each([
    ["home", Home],
    ["how it works", WorkflowPage],
  ])("%s promises nothing the site does not do", (_, Page) => {
    const html = renderToStaticMarkup(createElement(Page));
    for (const claim of BANNED) expect(html).not.toMatch(claim);
  });
});
