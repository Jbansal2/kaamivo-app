// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { KaamivoApi } from "@shared/types";
import { api, BUSY_AFTER_MS } from "./api";

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("button loaders", () => {
  it("spins the clicked button while its call is slow, then stops", async () => {
    vi.useFakeTimers();
    let finish: (v: string) => void = () => {};
    const slow = vi.fn(
      () => new Promise<string>((resolve) => (finish = resolve)),
    );
    window.kaamivo = { memory: { list: slow } } as unknown as KaamivoApi;
    const button = document.createElement("button");
    button.textContent = "Save";
    button.addEventListener("click", () => void api().memory.list("a"));
    document.body.append(button);

    button.click();
    expect(slow).toHaveBeenCalledWith("a");
    // quick calls show nothing
    expect(button.hasAttribute("data-busy")).toBe(false);
    vi.advanceTimersByTime(BUSY_AFTER_MS + 10);
    expect(button.getAttribute("aria-busy")).toBe("true");

    finish("done");
    await vi.runAllTimersAsync();
    expect(button.hasAttribute("data-busy")).toBe(false);
  });

  it("leaves buttons alone for calls nobody clicked for", async () => {
    vi.useFakeTimers();
    const slow = vi.fn(() => new Promise(() => {}));
    window.kaamivo = { memory: { list: slow } } as unknown as KaamivoApi;
    const button = document.createElement("button");
    document.body.append(button);
    button.click();
    vi.advanceTimersByTime(500);
    void api().memory.list("a"); // e.g. a timer or a refresh
    vi.advanceTimersByTime(BUSY_AFTER_MS + 10);
    expect(button.hasAttribute("data-busy")).toBe(false);
  });
});
