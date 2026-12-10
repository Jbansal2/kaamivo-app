import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { installBrowserMocks } from "./browser";

beforeEach(() => {
  if (typeof window !== "undefined") installBrowserMocks();
});

afterEach(() => {
  cleanup();
  if (typeof localStorage !== "undefined") localStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// jsdom exposes <dialog>, but does not implement its browser methods.
if (typeof HTMLDialogElement !== "undefined") {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
}
