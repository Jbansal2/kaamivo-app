import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import NotFound from "../../NotFound";
import { renderPage } from "../../prerender";
import { pagePaths } from "../pages";

describe("404 page", () => {
  it("offers accessible links back to the landing page and agents", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "We couldn’t find that page.",
    );
    expect(screen.getByText("ERROR 404 · A SMALL DETOUR")).toBeVisible();
    for (const link of screen.getAllByRole("link", { name: /Back to home/ }))
      expect(link).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("link", { name: /Meet your agents/ }),
    ).toHaveAttribute("href", "/#agents");
    expect(screen.getByRole("link", { name: "Kaamivo home" })).toHaveAttribute(
      "href",
      "/",
    );
  });
  it("is rendered for unknown URLs but is excluded from the sitemap and indexing", () => {
    const page = renderPage("/missing-page/");
    expect(page.html).toContain("ERROR 404");
    expect(page.head).toContain('content="noindex, follow"');
    expect(pagePaths).not.toContain("/missing-page/");
  });
});
