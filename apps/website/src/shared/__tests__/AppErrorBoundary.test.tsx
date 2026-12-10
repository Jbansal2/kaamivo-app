import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AppErrorBoundary from "../AppErrorBoundary";
import { log } from "../log";

vi.mock("../log", () => ({ log: vi.fn() }));

describe("AppErrorBoundary", () => {
  it("renders healthy page content", () => {
    render(
      <AppErrorBoundary>
        <h1>Welcome</h1>
      </AppErrorBoundary>,
    );
    expect(screen.getByRole("heading", { name: "Welcome" })).toBeVisible();
    expect(log).not.toHaveBeenCalled();
  });

  it("offers recovery and reports only a fixed event after a render failure", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    function Broken(): never {
      throw new Error("Private content must not be reported");
    }
    render(
      <AppErrorBoundary>
        <Broken />
      </AppErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Let’s try that again.",
    );
    expect(
      screen.getByRole("link", { name: "Reload Kaamivo" }),
    ).toHaveAttribute("href", "/");
    expect(log).toHaveBeenCalledExactlyOnceWith("error", "app.render_failed");
    expect(screen.queryByText(/Private content/)).not.toBeInTheDocument();
  });
});
