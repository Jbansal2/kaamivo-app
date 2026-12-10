import { describe, expect, it } from "vitest";
import { metadataFor, pagePaths, siteOrigin } from "../pages";
import { renderPage } from "../../prerender";
import { docPaths } from "../../docs/docsContent";

describe("site SEO", () => {
  it("publishes the landing page and the five resource pages", () => {
    expect(pagePaths.slice(0, 6)).toEqual([
      "/",
      "/news/",
      "/guides/",
      "/compare/",
      "/plugins/",
      "/changelog/",
    ]);
    expect(pagePaths.slice(6)).toEqual(docPaths);
    const { html, head } = renderPage("/");
    expect(html).toContain("AI agents for research");
    expect(html).not.toContain('href="/agents/"');
    expect(head).toContain(`href="${siteOrigin}/"`);
    expect(head).not.toContain("noindex");
  });

  it.each(pagePaths.filter((p) => p !== "/"))(
    "gives %s its own title, description, canonical URL and heading",
    (path) => {
      const meta = metadataFor(path);
      expect(meta.indexable).toBe(true);
      expect(meta.title).not.toBe(metadataFor("/").title);
      const { head, html } = renderPage(path);
      expect(head).toContain(`href="${siteOrigin}${path}"`);
      expect(head).not.toContain("noindex");
      expect(html).toMatch(/<h1[^>]*>/);
    },
  );

  it("gives every page a unique title", () => {
    const titles = pagePaths.map((p) => metadataFor(p).title);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it.each(["/agents/", "/agents/sales/", "/agents/research/", "/unknown/"])(
    "does not publish or index the removed URL %s",
    (path) => {
      expect(metadataFor(path).indexable).toBe(false);
      const page = renderPage(path);
      expect(page.head).toContain('content="noindex, follow"');
      expect(page.html).toContain("We couldn’t find that page.");
    },
  );

  it("keeps previews out of search results", () => {
    expect(renderPage("/", true).head).toContain('content="noindex, follow"');
  });

  it("provides accurate canonical and structured data for the homepage", () => {
    const markup = new DOMParser().parseFromString(
      renderPage("/").head,
      "text/html",
    );
    expect(
      markup.querySelector('link[rel="canonical"]')?.getAttribute("href"),
    ).toBe(`${siteOrigin}/`);
    const graph = JSON.parse(
      markup.querySelector('script[type="application/ld+json"]')!.textContent!,
    )["@graph"];
    expect(
      graph.find((node: Record<string, string>) => node["@type"] === "WebPage")
        .url,
    ).toBe(`${siteOrigin}/`);
    expect(JSON.stringify(graph)).not.toMatch(
      /aggregateRating|reviewCount|priceCurrency/,
    );
  });
});
