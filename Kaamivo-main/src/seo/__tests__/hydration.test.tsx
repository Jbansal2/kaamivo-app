import { act } from "@testing-library/react";
import { hydrateRoot, type Root as ReactRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import Root from "../../Root";
import { renderPage } from "../../prerender";

describe("prerendered page hydration", () => {
  it.each([
    "/",
    "/404/",
    "/news/",
    "/guides/",
    "/compare/",
    "/plugins/",
    "/changelog/",
  ])("hydrates %s without discarding its server HTML", async (path) => {
    const container = document.createElement("div");
    container.innerHTML = renderPage(path).html;
    document.body.appendChild(container);
    const originalHeading = container.querySelector("h1");
    const onRecoverableError = vi.fn();
    let root: ReactRoot | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, <Root path={path} />, {
          onRecoverableError,
        });
      });
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(container.querySelector("h1")).toBe(originalHeading);
    } finally {
      act(() => root?.unmount());
      container.remove();
    }
  });
});
