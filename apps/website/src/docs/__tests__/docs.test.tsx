import { describe, expect, it } from "vitest";
import { renderPage } from "../../prerender";
import { docByPath, docPages, docPath, docPaths } from "../docsContent";

const screenshots = Object.keys(
  import.meta.glob("../../../public/docs/*.jpg"),
).map((f) => f.split("/").pop());

describe("docs", () => {
  it("has a page for every path, with unique slugs", () => {
    expect(screenshots.length).toBeGreaterThan(10);
    expect(new Set(docPaths).size).toBe(docPaths.length);
    for (const p of docPaths) expect(docByPath(p)).toBeTruthy();
    expect(docByPath("/docs/")).toBe(docPages[0]);
  });

  it.each(docPaths)("renders %s with a heading and working links", (path) => {
    const { html } = renderPage(path);
    expect(html).toMatch(/<h1[^>]*>/);
    const page = docByPath(path)!;
    for (const b of page.blocks) expect(html).toContain(`id="${b.id}"`);
    const docLinks = [...html.matchAll(/href="(\/docs\/[^"#]*)/g)]
      .map((m) => m[1])
      .filter((h) => !/\.(jpg|png)$/.test(h));
    for (const href of docLinks) expect(docPaths).toContain(href);
    const shots = [...html.matchAll(/src="\/docs\/([^"]+)"/g)].map((m) => m[1]);
    for (const s of shots) expect(screenshots, s).toContain(s);
  });

  it("links every page from the sidebar", () => {
    const { html } = renderPage(docPath(docPages[0]));
    for (const p of docPaths) expect(html).toContain(`href="${p}"`);
  });
});
