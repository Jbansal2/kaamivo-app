import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import SiteHeader from "../SiteHeader";
import { navMenus } from "../siteNav";
import { pagePaths } from "../../seo/pages";

describe("Main menu", () => {
  it("only links to published pages", () => {
    for (const menu of navMenus)
      for (const link of [menu, ...(menu.items ?? [])])
        expect(pagePaths).toContain(new URL(link.href, "https://x").pathname);
  });

  it("opens a dropdown on click and closes it with Escape", async () => {
    render(<SiteHeader />);
    const user = userEvent.setup();
    const guides = screen.getByRole("button", { name: "Guides" });
    await user.click(guides);
    expect(guides).toHaveAttribute("aria-expanded", "true");
    const panel = document.getElementById(
      guides.getAttribute("aria-controls")!,
    )!;
    expect(panel).toHaveAttribute("data-open", "true");
    expect(
      within(panel).getByRole("link", { name: /Getting started/ }),
    ).toHaveAttribute("href", "/guides/#getting-started");
    await user.keyboard("{Escape}");
    expect(guides).toHaveAttribute("aria-expanded", "false");
    expect(guides).toHaveFocus();
  });

  it("opens on mouse hover, keeps one menu open at a time and closes on outside click", async () => {
    render(<SiteHeader />);
    const user = userEvent.setup();
    const news = screen.getByRole("button", { name: "News" });
    const plugins = screen.getByRole("button", { name: "Plugins" });
    await user.hover(news);
    expect(news).toHaveAttribute("aria-expanded", "true");
    await user.click(plugins);
    expect(plugins).toHaveAttribute("aria-expanded", "true");
    expect(news).toHaveAttribute("aria-expanded", "false");
    fireEvent.pointerDown(document.body);
    expect(plugins).toHaveAttribute("aria-expanded", "false");
  });

  it("closes after hovering away", async () => {
    render(<SiteHeader />);
    const user = userEvent.setup();
    const compare = screen.getByRole("button", { name: "Compare" });
    await user.hover(compare);
    expect(compare).toHaveAttribute("aria-expanded", "true");
    await user.unhover(compare);
    await new Promise((r) => setTimeout(r, 200));
    expect(compare).toHaveAttribute("aria-expanded", "false");
  });

  it("marks the current page", () => {
    render(<SiteHeader currentPath="/changelog/" />);
    expect(screen.getByRole("link", { name: "Changelog" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
