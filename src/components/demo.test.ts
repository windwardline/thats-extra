import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "@/app/(public)/page";
import { DemoForm } from "@/components/demo-form";
import { SampleOutput } from "@/components/sample-output";
import { generateSamplePackage } from "@/lib/generator";
import { MIDTOWN_SCENARIO } from "@/lib/sample-scenario";
import { fieldReportSchema } from "@/lib/schema";

const form = renderToStaticMarkup(createElement(DemoForm, { initialSample: false }));
const pkg = generateSamplePackage(MIDTOWN_SCENARIO);

describe("demo form", () => {
  it("has a labelled control for every field in the report", () => {
    for (const key of Object.keys(fieldReportSchema.shape)) {
      expect(form, key).toContain(`for="${key}"`);
      expect(form, key).toMatch(new RegExp(`<(input|select|textarea)[^>]* id="${key}"`));
    }
  });

  it("uses 16px text on phones, so iOS does not zoom in on a tap", () => {
    const controls = form.match(/<(input|select|textarea)[^>]*>/g) ?? [];
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) expect(control).toMatch(/text-base sm:text-sm/);
  });
});

describe("change request result", () => {
  const html = renderToStaticMarkup(createElement(SampleOutput, { pkg, source: "sample" }));

  it("leads with the letter to the GC, then the email", () => {
    const letter = html.indexOf("To the Project Team,");
    const email = html.indexOf("Subject: Change Request");
    expect(letter).toBeGreaterThan(-1);
    expect(letter).toBeLessThan(email);
    expect(email).toBeLessThan(html.indexOf("Executive Summary"));
  });

  it("shows only the letter on the home page", () => {
    const home = renderToStaticMarkup(createElement(Home));
    expect(home).toContain("To the Project Team,");
    expect(home).not.toContain("Executive Summary");
  });
});
