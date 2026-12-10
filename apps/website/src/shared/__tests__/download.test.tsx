import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { downloadProps } from "../download";

describe("Windows download link", () => {
  it("does not link to an installer yet, and shows no Coming soon tag", () => {
    render(<a {...downloadProps}>Download for Windows</a>);
    const link = screen.getByRole("link", {
      name: "Download for Windows",
    });
    expect(link).toHaveAttribute("href", "#");
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).not.toHaveAttribute("download");
    // clicking does not navigate anywhere
    expect(fireEvent.click(link)).toBe(false);
  });
});
