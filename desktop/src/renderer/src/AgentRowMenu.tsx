import { useCallback, useRef, useState, type ReactNode } from "react";
import type { Agent } from "@shared/agents";
import { createPortal } from "react-dom";
import { useDismiss } from "./useDismiss";

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {d}
  </svg>
);

const ICONS = {
  pin: icon(<path d="M9 3h6l-1 6 4 4H6l4-4ZM12 13v8" />),
  move: icon(
    <>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
      <path d="M12 11v5M9.5 13.5h5" />
    </>,
  ),
  unread: icon(
    <>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </>,
  ),
  thread: icon(<path d="M4 20h4L19 9l-4-4L4 16Z" />),
  threads: icon(<path d="M4 5h11v8H8l-4 3ZM9 16v1h7l4 3v-9h-3" />),
  rename: icon(<path d="M4 20h4L19 9l-4-4L4 16ZM13.5 6.5l4 4" />),
  copy: icon(
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>,
  ),
  more: icon(
    <>
      <circle cx="5" cy="12" r="1.3" />
      <circle cx="12" cy="12" r="1.3" />
      <circle cx="19" cy="12" r="1.3" />
    </>,
  ),
  archive: icon(
    <>
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" />
    </>,
  ),
  trash: icon(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />),
};

/** The "•••" button on an agent row and the menu it opens. */
export default function AgentRowMenu({
  agent,
  pinned,
  unread,
  onPin,
  onToggleUnread,
  onRename,
  onDelete,
}: {
  agent: Agent;
  pinned: boolean;
  unread: boolean;
  onPin: () => void;
  onToggleUnread: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [place, setPlace] = useState({ top: 0, left: 0 });
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    setConfirm(false);
  }, []);
  const list = useRef<HTMLDivElement>(null);
  useDismiss(wrap, open, close, list);

  const run = (action: () => void) => () => {
    close();
    action();
  };
  const soon = (label: string, iconNode: ReactNode, chevron = false) => (
    <button
      type="button"
      role="menuitem"
      className="rm-item"
      aria-disabled="true"
      title="Coming soon"
      onClick={(e) => e.preventDefault()}
    >
      {iconNode}
      <span>{label}</span>
      <small>{chevron ? "›" : "Soon"}</small>
    </button>
  );

  return (
    <div className={`row-menu${open ? " is-open" : ""}`} ref={wrap}>
      <button
        ref={trigger}
        type="button"
        className="row-menu-btn"
        aria-label="Options"
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Options for ${agent.name}`}
        onClick={() => {
          const rect = trigger.current?.getBoundingClientRect();
          if (rect) {
            // keep the menu inside the window
            const top = Math.min(rect.bottom + 4, window.innerHeight - 380);
            setPlace({ top: Math.max(8, top), left: rect.left - 8 });
          }
          setConfirm(false);
          setOpen(!open);
        }}
      >
        {ICONS.more}
      </button>
      {open &&
        createPortal(
          <div
            ref={list}
            className="row-menu-list"
            role="menu"
            aria-label={`${agent.name} options`}
            style={{ top: place.top, left: place.left }}
          >
            {confirm ? (
              <div className="rm-confirm">
                <p>Delete {agent.name} and its chat?</p>
                <div>
                  <button type="button" className="btn" onClick={close}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={run(onDelete)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="rm-item"
                  onClick={run(onPin)}
                >
                  {ICONS.pin}
                  <span>{pinned ? "Unpin" : "Pin"}</span>
                </button>
                {soon("Move to department", ICONS.move, true)}
                <button
                  type="button"
                  role="menuitem"
                  className="rm-item"
                  onClick={run(onToggleUnread)}
                >
                  {ICONS.unread}
                  <span>{unread ? "Mark as read" : "Mark as unread"}</span>
                </button>
                <hr />
                {soon("New thread", ICONS.thread)}
                {soon("View threads", ICONS.threads)}
                <hr />
                <button
                  type="button"
                  role="menuitem"
                  className="rm-item"
                  onClick={run(onRename)}
                >
                  {ICONS.rename}
                  <span>Rename</span>
                </button>
                <hr />
                <button
                  type="button"
                  role="menuitem"
                  className="rm-item"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(agent.id);
                      setCopied(true);
                      window.setTimeout(() => {
                        setCopied(false);
                        close();
                      }, 900);
                    } catch {
                      close();
                    }
                  }}
                >
                  {ICONS.copy}
                  <span>{copied ? "Copied" : "Copy agent ID"}</span>
                </button>
                {soon("More", ICONS.more, true)}
                <hr />
                {soon("Archive", ICONS.archive)}
                <button
                  type="button"
                  role="menuitem"
                  className="rm-item rm-danger"
                  onClick={() => setConfirm(true)}
                >
                  {ICONS.trash}
                  <span>Delete</span>
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
