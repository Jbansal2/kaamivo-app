import { vi } from "vitest";

// Real component effects run in tests; only browser APIs missing from jsdom are stubbed.
export function installBrowserMocks(reducedMotion = true) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((media: string) => ({
      matches: reducedMotion && media.includes("prefers-reduced-motion"),
      media,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }
      observe(target: Element) {
        // Hidden chat sessions do not intersect the viewport.
        this.callback(
          [
            {
              target,
              isIntersecting: !target.closest("[hidden]"),
            } as IntersectionObserverEntry,
          ],
          this as unknown as IntersectionObserver,
        );
      }
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  Object.defineProperty(Element.prototype, "scrollTo", {
    configurable: true,
    value: vi.fn(),
  });
  Object.defineProperty(Element.prototype, "animate", {
    configurable: true,
    value: vi.fn(() => ({ cancel: vi.fn() })),
  });
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
}
