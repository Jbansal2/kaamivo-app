import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import InfoPage from "../InfoPage";
import { infoPaths } from "../pageMeta";
import { navMenus } from "../../shared/siteNav";

describe("Resource pages", () => {
  it.each(infoPaths)(
    "%s has a heading and every menu link to it lands on a real section",
    (path) => {
      const { container } = render(<InfoPage path={path} />);
      expect(screen.getByRole("heading", { level: 1 })).toBeVisible();
      const links = navMenus.flatMap((m) => [m, ...(m.items ?? [])]);
      for (const link of links) {
        const [linkPath, hash] = link.href.split("#");
        if (linkPath === path && hash)
          expect(container.querySelector(`#${hash}`)).toBeInTheDocument();
      }
    },
  );

  it("opens the contact form from the footer", async () => {
    render(<InfoPage path="/guides/" />);
    await userEvent.click(
      screen.getByRole("button", { name: "Contact sales" }),
    );
    expect(
      screen.getByRole("dialog", { name: /What’s your next big thing/ }),
    ).toBeVisible();
  });
});
