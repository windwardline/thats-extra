import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import DemoPage from "@/app/demo/page";
import Home from "@/app/page";
import WorkflowPage from "@/app/workflow/page";

describe("page headings", () => {
  it("gives every page exactly one main heading", async () => {
    const pages = {
      home: createElement(Home),
      demo: await DemoPage({ searchParams: Promise.resolve({}) }),
      workflow: createElement(WorkflowPage),
    };
    for (const [name, page] of Object.entries(pages)) {
      expect(renderToStaticMarkup(page).match(/<h1[ >]/g), name).toHaveLength(1);
    }
  });
});
