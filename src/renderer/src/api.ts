import type { KaamivoApi } from "@shared/types";

declare global {
  interface Window {
    kaamivo: KaamivoApi;
  }
}

/**
 * Loaders everywhere, without wiring each button: when a click starts a
 * call to the back end, that button shows a spinner (and can't be pressed
 * again) until the call finishes. Quick calls (under BUSY_AFTER_MS) show
 * nothing, so the app doesn't flicker.
 */
export const BUSY_AFTER_MS = 250;
/** a call this soon after a click belongs to that click */
const CLICK_WINDOW_MS = 120;

let lastClick: { el: HTMLButtonElement; at: number } | null = null;
const pendingFor = new Map<HTMLButtonElement, number>();

if (typeof document !== "undefined")
  document.addEventListener(
    "click",
    (e) => {
      const el = (e.target as Element | null)?.closest?.("button");
      lastClick = el ? { el, at: Date.now() } : null;
    },
    true,
  );

function markBusy(el: HTMLButtonElement, on: boolean) {
  if (on) {
    // keep the spinner in the button's own text colour
    el.style.setProperty("--busy-ink", getComputedStyle(el).color);
    el.setAttribute("data-busy", "");
    el.setAttribute("aria-busy", "true");
  } else {
    el.removeAttribute("data-busy");
    el.removeAttribute("aria-busy");
  }
}

function followClick(work: Promise<unknown>) {
  const click = lastClick;
  if (!click || Date.now() - click.at > CLICK_WINDOW_MS) return;
  const el = click.el;
  pendingFor.set(el, (pendingFor.get(el) ?? 0) + 1);
  const timer = setTimeout(() => {
    if (pendingFor.get(el) && el.isConnected) markBusy(el, true);
  }, BUSY_AFTER_MS);
  const settle = () => {
    clearTimeout(timer);
    const left = (pendingFor.get(el) ?? 1) - 1;
    if (left > 0) pendingFor.set(el, left);
    else {
      pendingFor.delete(el);
      markBusy(el, false);
    }
  };
  work.then(settle, settle);
}

const wrapped = new WeakMap<object, object>();

/** The same API, with every call that returns a promise watched. */
function watched<T extends object>(raw: T): T {
  const hit = wrapped.get(raw);
  if (hit) return hit as T;
  const out = {} as Record<string, unknown>;
  for (const key of Object.keys(raw)) {
    Object.defineProperty(out, key, {
      enumerable: true,
      get() {
        // read late, so a swapped-out function (or test mock) still works
        const value = (raw as Record<string, unknown>)[key];
        if (typeof value === "function")
          return (...args: unknown[]) => {
            const result = (value as (...a: unknown[]) => unknown).apply(
              raw,
              args,
            );
            if (typeof (result as Promise<unknown>)?.then === "function")
              followClick(Promise.resolve(result));
            return result;
          };
        if (value && typeof value === "object") return watched(value);
        return value;
      },
    });
  }
  wrapped.set(raw, out);
  return out as T;
}

/** The app's bridge to its back end (see src/preload). */
export const api = (): KaamivoApi =>
  window.kaamivo ? watched(window.kaamivo) : window.kaamivo;
