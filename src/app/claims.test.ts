import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import DemoPage from "@/app/(public)/demo/page";
import HowItWorksPage from "@/app/(public)/how-it-works/page";
import Home from "@/app/(public)/page";
import PrivacyPage from "@/app/(public)/privacy/page";

vi.mock("@/app/(public)/demo/actions", () => ({ draftForDemo: vi.fn() }));

// Things this site does not do, and plumbing a visitor has no use for.
const BANNED = [
  /zapier/i, /gpt-oss/i, /API_KEY/, /WEBHOOK/, /google (doc|sheet)/i, /recovered revenue/i,
  /in their inbox/i, /guarantee/i, /legally binding/i, /tamper-?proof/i, /\bdelivered\b/i,
  /verified identity/i, /e-?signature/i, /request access/i,
];
const html = (Page: () => React.ReactElement) => renderToStaticMarkup(createElement(Page));

describe("public claims", () => {
  it.each([
    ["home", Home],
    ["demo", DemoPage],
    ["how it works", HowItWorksPage],
    ["privacy", PrivacyPage],
  ])("%s promises nothing the site does not do, under one main heading", (_, Page) => {
    const page = html(Page);
    for (const claim of BANNED) expect(page).not.toMatch(claim);
    expect(page.match(/<h1[ >]/g)).toHaveLength(1);
  });

  it("says a confirmation is not an approval, on the home page and in the answers", () => {
    expect(html(Home)).toContain("approve a price");
    expect(html(HowItWorksPage)).toContain("does not approve a price");
  });

  it("tells demo visitors where their words go, before they send them", () => {
    expect(html(DemoPage)).toContain("goes to Groq, an AI provider");
  });

  it("names every company that handles records", () => {
    for (const name of ["Vercel", "Supabase", "Resend", "Groq"]) expect(html(PrivacyPage)).toContain(name);
  });
});
