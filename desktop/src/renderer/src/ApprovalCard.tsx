import { useState } from "react";
import type { Approval } from "@shared/types";

/**
 * A small Allow / Deny card: who, and in plain words what they want to do.
 * The exact command is one click away under "Details".
 */
export default function ApprovalCard({
  who,
  approval,
  onDecide,
}: {
  who: string;
  approval: Approval;
  onDecide: (allow: boolean, all?: boolean | "always") => void;
}) {
  const [open, setOpen] = useState(false);
  const what = approval.summary || approval.detail.split("\n")[0];
  return (
    <div
      className="approval-card is-simple"
      role="group"
      aria-label={`${who} wants to: ${what}`}
    >
      <div className="approval-line">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6Z" />
        </svg>
        <span className="approval-what">
          <strong>{who}</strong> wants to{" "}
          <em>{what.charAt(0).toLowerCase() + what.slice(1)}</em>
        </span>
        <button
          type="button"
          className="approval-more"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? "Hide" : "Details"}
        </button>
        <button type="button" className="btn" onClick={() => onDecide(false)}>
          Deny
        </button>
        {approval.always && (
          <button
            type="button"
            className="btn approval-always"
            title={`${approval.always} for ${who}. Deleting, installing and passwords still ask.`}
            onClick={() => onDecide(true, "always")}
          >
            Always allow
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onDecide(true)}
        >
          Allow
        </button>
      </div>
      {open && (
        <>
          <pre className="approval-detail">{approval.detail}</pre>
          <button
            type="button"
            className="approval-all"
            title="Allow this and every other step until this reply ends"
            onClick={() => onDecide(true, true)}
          >
            Allow everything in this reply
          </button>
        </>
      )}
    </div>
  );
}
