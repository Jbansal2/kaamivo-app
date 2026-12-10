import { useState } from "react";
import type { Step } from "@shared/types";

/** 15000 → "15s", 65000 → "1m 5s" */
export const took = (ms: number) => {
  const secs = Math.max(1, Math.round(ms / 1000));
  return secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${secs % 60}s`;
};

/**
 * What an agent did for a reply. While it works: "Thinking it through"
 * with each tool live (spinner, then ✓). After: "N steps · 15s ›" like
 * OpenBot, which opens the list. Writing the answer counts as a step.
 */
export default function Activity({
  steps,
  live,
  durationMs,
}: {
  steps: (Step | string)[];
  live: boolean;
  durationMs?: number;
}) {
  const [open, setOpen] = useState(live);
  const items = steps.map((s, i) =>
    typeof s === "string"
      ? { id: String(i), label: s, status: "done" as const }
      : s,
  );
  if (live && !items.length) return null;
  const list = live
    ? items
    : [
        ...items,
        { id: "reply", label: "Wrote the reply", status: "done" as const },
      ];
  const count = list.length;
  return (
    <div className={`activity${live ? " is-live" : ""}`}>
      <button
        type="button"
        className="activity-head"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {live ? (
          <span className="activity-shimmer">Thinking it through</span>
        ) : (
          <>
            <strong>
              {count} {count === 1 ? "step" : "steps"}
            </strong>
            {durationMs !== undefined && (
              <span className="activity-time">{took(durationMs)}</span>
            )}
          </>
        )}
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={open ? "is-open" : ""}
        >
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
      {open && (
        <ol className="activity-list" aria-label="What the agent did">
          {list.map((s) => (
            <li key={s.id} className={`activity-step is-${s.status}`}>
              <span className="activity-mark" aria-hidden="true">
                {s.status === "done" ? "✓" : ""}
              </span>
              <span>{s.label}</span>
              {s.status === "running" && (
                <span className="sr-only"> (running)</span>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
