import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { REACTIONS, type ChatMessage } from "@shared/types";
import { useDismiss } from "./useDismiss";

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {d}
  </svg>
);
const ICONS = {
  react: icon(
    <>
      <circle cx="11" cy="12" r="8" />
      <path d="M8 14.5c.8 1 1.8 1.5 3 1.5s2.2-.5 3-1.5M8.5 10h.01M13.5 10h.01M19 3v4M17 5h4" />
    </>,
  ),
  more: icon(
    <>
      <circle cx="5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="19" cy="12" r="1.4" />
    </>,
  ),
  reply: icon(<path d="M10 7 5 12l5 5M5 12h9a5 5 0 0 1 5 5v1" />),
  copy: icon(
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>,
  ),
  speak: icon(
    <path d="M4 10v4h3l5 4V6l-5 4H4ZM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" />,
  ),
  code: icon(<path d="m8 8-4 4 4 4M16 8l4 4-4 4" />),
  pin: icon(<path d="M9 3h6l-1 6 4 4H6l4-4ZM12 13v8" />),
  fork: icon(
    <>
      <circle cx="6" cy="5" r="2" />
      <circle cx="18" cy="5" r="2" />
      <circle cx="12" cy="19" r="2" />
      <path d="M6 7v2a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V7M12 12v5" />
    </>,
  ),
};

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/**
 * What shows when you hover a message: a reaction picker, a "•••" menu
 * (reply, copy, read aloud, raw markdown, pin, copy ID) and the time.
 */
export default function MessageActions({
  message,
  raw,
  onReact,
  onPin,
  onReply,
  onToggleRaw,
}: {
  message: ChatMessage;
  raw: boolean;
  onReact: (emoji: string | null) => void;
  onPin: (pinned: boolean) => void;
  onReply: () => void;
  onToggleRaw: () => void;
}) {
  const [open, setOpen] = useState<"react" | "menu" | null>(null);
  const [place, setPlace] = useState({ top: 0, left: 0 });
  const [note, setNote] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(null), []);
  useDismiss(bar, open !== null, close, pop);

  // stop reading aloud if this message goes away
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const openAt = (kind: "react" | "menu", el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const height = kind === "menu" ? 300 : 52;
    const below = r.bottom + 6 + height < window.innerHeight;
    setPlace({
      top: below ? r.bottom + 6 : r.top - 6 - height,
      left: Math.min(r.left, window.innerWidth - 250),
    });
    setOpen(open === kind ? null : kind);
  };
  const flash = (text: string) => {
    setNote(text);
    window.setTimeout(() => setNote(""), 1200);
  };
  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash(label);
    } catch {
      flash("Couldn't copy");
    }
    close();
  };
  const speak = () => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
    } else {
      const say = new SpeechSynthesisUtterance(
        message.text.replace(/[*_`#>]/g, ""),
      );
      say.onend = () => setSpeaking(false);
      synth.cancel();
      synth.speak(say);
      setSpeaking(true);
    }
    close();
  };
  const item = (
    label: string,
    iconNode: ReactNode,
    action: () => void,
    extra?: { disabled?: boolean; hint?: string },
  ) => (
    <button
      type="button"
      role="menuitem"
      className="ma-item"
      aria-disabled={extra?.disabled || undefined}
      title={extra?.hint}
      onClick={(e) => {
        if (extra?.disabled) return e.preventDefault();
        action();
      }}
    >
      {iconNode}
      <span>{label}</span>
      {extra?.disabled && <small>Soon</small>}
    </button>
  );

  return (
    <div className={`msg-actions${open ? " is-open" : ""}`} ref={bar}>
      {message.role !== "user" && (
        <button
          type="button"
          className="ma-btn"
          aria-label="React"
          title="React"
          aria-expanded={open === "react"}
          onClick={(e) => openAt("react", e.currentTarget)}
        >
          {ICONS.react}
        </button>
      )}
      <button
        type="button"
        className="ma-btn"
        aria-label="More actions"
        title="More"
        aria-haspopup="menu"
        aria-expanded={open === "menu"}
        onClick={(e) => openAt("menu", e.currentTarget)}
      >
        {ICONS.more}
      </button>
      <time dateTime={message.at} title={new Date(message.at).toLocaleString()}>
        {time(message.at)}
      </time>
      {note && (
        <span className="ma-note" role="status">
          {note}
        </span>
      )}

      {open === "react" &&
        createPortal(
          <div
            ref={pop}
            className="ma-reactions"
            role="group"
            aria-label="Reactions"
            style={place}
          >
            {REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`React ${emoji}`}
                aria-pressed={message.reaction === emoji}
                className={message.reaction === emoji ? "is-on" : ""}
                onClick={() => {
                  onReact(message.reaction === emoji ? null : emoji);
                  close();
                }}
              >
                {emoji}
              </button>
            ))}
          </div>,
          document.body,
        )}

      {open === "menu" &&
        createPortal(
          <div
            ref={pop}
            className="ma-menu"
            role="menu"
            aria-label="Message actions"
            style={place}
          >
            {item("Reply", ICONS.reply, () => {
              onReply();
              close();
            })}
            {item(
              "Copy message",
              ICONS.copy,
              () => void copy(message.text, "Copied"),
            )}
            {item(
              speaking ? "Stop reading" : "Read this aloud",
              ICONS.speak,
              speak,
              { disabled: !window.speechSynthesis },
            )}
            {item(
              raw ? "Show formatted" : "Show raw markdown",
              ICONS.code,
              () => {
                onToggleRaw();
                close();
              },
            )}
            {item(
              message.pinned ? "Unpin message" : "Pin message",
              ICONS.pin,
              () => {
                onPin(!message.pinned);
                close();
              },
            )}
            {item(
              "Copy message ID",
              ICONS.copy,
              () => void copy(message.id, "ID copied"),
            )}
            {item("Fork conversation from here", ICONS.fork, () => {}, {
              disabled: true,
              hint: "Coming soon",
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
