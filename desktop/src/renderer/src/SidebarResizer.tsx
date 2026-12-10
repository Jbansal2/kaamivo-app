import { useCallback, useEffect, useState } from "react";

export const SIDEBAR_MIN = 220;
export const SIDEBAR_MAX = 440;
export const SIDEBAR_DEFAULT = 268;
const KEY = "kaamivo.sidebarWidth";

const clamp = (n: number) =>
  Math.round(Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, n)));

/** The sidebar's width, remembered on this PC. */
export function useSidebarWidth() {
  const [width, setWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(KEY));
      return saved ? clamp(saved) : SIDEBAR_DEFAULT;
    } catch {
      return SIDEBAR_DEFAULT;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(KEY, String(width));
    } catch {
      // storage off: the width just isn't remembered
    }
  }, [width]);
  return [width, useCallback((n: number) => setWidth(clamp(n)), [])] as const;
}

/**
 * The thin line between the sidebar and the chat, like OpenBot's: drag it
 * to make the sidebar wider or narrower, double-click to reset. Arrow keys
 * work too.
 */
export default function SidebarResizer({
  width,
  onResize,
}: {
  width: number;
  onResize: (width: number) => void;
}) {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const move = (e: PointerEvent) =>
      Number.isFinite(e.clientX) && onResize(e.clientX);
    const up = () => setDragging(false);
    document.body.classList.add("is-resizing");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("blur", up);
    return () => {
      document.body.classList.remove("is-resizing");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("blur", up);
    };
  }, [dragging, onResize]);

  return (
    <div
      className={`sidebar-resizer${dragging ? " is-dragging" : ""}`}
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize sidebar"
      aria-valuemin={SIDEBAR_MIN}
      aria-valuemax={SIDEBAR_MAX}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDoubleClick={() => onResize(SIDEBAR_DEFAULT)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onResize(width - 16);
        else if (e.key === "ArrowRight") onResize(width + 16);
        else return;
        e.preventDefault();
      }}
    />
  );
}
