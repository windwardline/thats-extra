import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import PrivacyPage from "@/app/(public)/privacy/page";
import { SiteFooter } from "@/components/site-footer";

vi.mock("@/app/(private)/signin/actions", () => ({ requestLink: vi.fn() }));
vi.mock("@/lib/auth/config", () => ({ authConfig: () => ({}) }));
vi.mock("@/lib/auth/viewer", () => ({ currentViewer: async () => null }));

const HELP = 'href="mailto:help@windwardline.com?subject=%5BThat&#x27;s%20Extra%5D%20Help"';

let signIn = "";
beforeEach(async () => {
  const { default: SignInPage } = await import("@/app/(private)/signin/page");
  signIn = renderToStaticMarkup(await SignInPage());
});

it("gives a way to write to us on every public page", () => {
  expect(renderToStaticMarkup(createElement(SiteFooter))).toContain(HELP);
});

it("says where to ask about what is kept, and who runs that mailbox", () => {
  const page = renderToStaticMarkup(createElement(PrivacyPage));
  expect(page).toContain(HELP);
  expect(page).toContain(">help@windwardline.com</a>");
  expect(page).toContain("Apple");
});

it("says how to ask for an invitation, beside the line that says you need one", () => {
  expect(signIn).toContain("by invitation");
  expect(signIn).toContain('href="mailto:help@windwardline.com?subject=%5BThat&#x27;s%20Extra%5D%20Invitation"');
});

it("never shows the address that only sends", () => {
  const pages = [SiteFooter, PrivacyPage].map((Page) => renderToStaticMarkup(createElement(Page)));
  for (const page of [...pages, signIn]) expect(page).not.toContain("login@");
});
