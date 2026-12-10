import { api } from "./api";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { Agent, ThinkingLevel } from "@shared/agents";
import type { ModelChoice } from "@shared/models";
import type {
  Approval,
  ChatMessage,
  KeyStatus,
  SendOptions,
  Settings,
} from "@shared/types";
import type { FileInfo } from "@shared/files";
import type { Live } from "./App";
import AgentIcon from "./bots/AgentIcon";
import Markdown from "./Markdown";
import ModelMenu from "./ModelMenu";
import MessageActions from "./MessageActions";
import { hideMemoryLines } from "@shared/memory";
import Activity from "./Activity";
import ApprovalCard from "./ApprovalCard";
import FileCards from "./FileCards";
import VoiceButton from "./VoiceButton";

/** MausBot's rule: 900+ characters or 12+ lines becomes a chip */
const LONG_PASTE_CHARS = 900;
const LONG_PASTE_LINES = 12;
const sizeLabel = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** Text colour that reads well on the agent's colour: dark on light ones. */
function inkOn(color: string): string {
  const hex = /^#?([0-9a-f]{6})$/i.exec(color.trim())?.[1];
  if (!hex) return "#ffffff";
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.4 ? "#161616" : "#ffffff";
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export default function ChatView({
  agent,
  team,
  messages,
  live,
  settings,
  keys,
  profileOpen,
  onOpenProfile,
  onSend,
  onStop,
  onClear,
  onDelete,
  onOpenSettings,
  onModel,
  onThinking,
  approvals = [],
  onApprove,
  onMark,
}: {
  agent: Agent;
  team: Agent[];
  messages: ChatMessage[];
  live?: Live;
  settings: Settings;
  keys: KeyStatus;
  profileOpen?: boolean;
  onOpenProfile?: () => void;
  onSend: (text: string, options?: SendOptions) => void;
  onStop: () => void;
  onClear: () => void;
  onDelete: () => void;
  onOpenSettings: () => void;
  onModel: (choice: ModelChoice | undefined) => void;
  /** how hard this agent thinks before answering */
  onThinking?: (level: ThinkingLevel) => void;
  approvals?: Approval[];
  onApprove?: (id: string, allow: boolean, all?: boolean | "always") => void;
  onMark?: (
    messageId: string,
    patch: { reaction?: string | null; pinned?: boolean },
  ) => void;
}) {
  // messages shown as raw markdown instead of formatted
  const [rawIds, setRawIds] = useState<Set<string>>(new Set());
  const find = (id?: string) => team.find((a) => a.id === id);
  const [draft, setDraft] = useState("");
  const [confirm, setConfirm] = useState<"clear" | "delete" | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);

  useEffect(() => input.current?.focus(), []);

  // the + menu and the ⋯ menu close on a click outside them or on Escape
  useEffect(() => {
    const openMenus = () =>
      Array.from(
        document.querySelectorAll<HTMLDetailsElement>(
          "details.composer-tools[open], details.chat-actions[open]",
        ),
      );
    const onDown = (e: PointerEvent) => {
      for (const menu of openMenus())
        if (!menu.contains(e.target as Node)) menu.removeAttribute("open");
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const menus = openMenus();
      for (const menu of menus) menu.removeAttribute("open");
      if (menus.length) input.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  // follow new text while the user is at the bottom of the conversation
  // a new Allow / Deny card always comes into view
  const cards = useRef(approvals.length);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && approvals.length > cards.current) stick.current = true;
    cards.current = approvals.length;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, live?.text, approvals.length]);

  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [draft]);

  // long pastes become chips above the box (like MausBot) instead of
  // flooding it; they're added under the typed text when sent
  const [pastes, setPastes] = useState<
    { id: number; text: string; lines: number; size: number }[]
  >([]);
  const pasteId = useRef(0);
  // Attach files: picked files waiting to be sent with the next message
  const [files, setFiles] = useState<FileInfo[]>([]);
  // Work until done: stays on until the user turns it off
  const [untilDone, setUntilDone] = useState(false);
  const closeTools = (el: Element) =>
    el.closest("details")?.removeAttribute("open");
  const attach = async () => {
    const picked = await api()
      .files.pick()
      .catch(() => []);
    if (picked.length)
      setFiles((list) => [
        ...list,
        ...picked.filter((f) => !list.some((x) => x.path === f.path)),
      ]);
    input.current?.focus();
  };

  const submit = () => {
    const typed = draft.trim();
    if ((!typed && !pastes.length && !files.length) || live) return;
    const pasted = pastes.map((p) => p.text).join("\n\n");
    const text = typed ? (pasted ? `${typed}\n\n${pasted}` : typed) : pasted;
    stick.current = true;
    onSend(text, {
      ...(files.length ? { attachments: files.map((f) => f.path) } : {}),
      ...(untilDone ? { untilDone: true } : {}),
    });
    setDraft("");
    setPastes([]);
    setFiles([]);
  };

  return (
    <section
      className="chat"
      aria-label={`Chat with ${agent.name}`}
      style={
        {
          "--agent": agent.color,
          "--agent-ink": inkOn(agent.color),
        } as CSSProperties
      }
    >
      <header className="chat-header">
        <button
          type="button"
          className="chat-who"
          aria-expanded={!!profileOpen}
          title={profileOpen ? "Hide profile" : "Show profile"}
          onClick={onOpenProfile}
        >
          <span className="chat-avatar">
            <AgentIcon
              color={agent.color}
              shape={agent.shape}
              active
              face={agent.face}
              mood={live ? "thinking" : undefined}
            />
          </span>
          <h1>{agent.name}</h1>
        </button>
        <div className="chat-title">
          <ModelMenu
            agentName={agent.name}
            own={agent.model}
            fallback={settings.defaultModel}
            keys={keys}
            onPick={onModel}
            onManage={onOpenSettings}
            thinking={agent.thinking ?? "auto"}
            onThinking={(thinking) => onThinking?.(thinking)}
          />
        </div>
        {confirm ? (
          <span className="clear-confirm">
            {confirm === "clear"
              ? "Clear this chat?"
              : `Delete ${agent.name} and its chat?`}
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (confirm === "clear") onClear();
                else onDelete();
                setConfirm(null);
              }}
            >
              {confirm === "clear" ? "Clear" : "Delete"}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setConfirm(null)}
            >
              Cancel
            </button>
          </span>
        ) : (
          <details className="chat-actions">
            <summary aria-label="Chat options" title="Chat options">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="5" cy="12" r="1.6" />
                <circle cx="12" cy="12" r="1.6" />
                <circle cx="19" cy="12" r="1.6" />
              </svg>
            </summary>
            <div className="chat-options-menu">
              {messages.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setConfirm("clear")}
                >
                  Clear chat
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!!live}
                onClick={() => setConfirm("delete")}
              >
                Delete agent
              </button>
            </div>
          </details>
        )}
      </header>

      <div
        className="chat-scroll"
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {messages.length > 0 && (
          <div className="chat-date">
            {new Date(messages[0].at).toDateString() ===
            new Date().toDateString()
              ? "Today"
              : new Date(messages[0].at).toLocaleDateString([], {
                  month: "short",
                  day: "numeric",
                })}{" "}
            {time(messages[0].at)}
          </div>
        )}
        {messages.length === 0 && !live ? null : (
          <ol className="messages" aria-live="polite">
            {messages.map((m) => (
              <li
                key={m.id}
                className={`msg msg-${m.role}${m.error ? " msg-error" : ""}`}
              >
                {m.role === "assistant" && (
                  <span className="msg-avatar" aria-hidden="true">
                    <AgentIcon
                      color={agent.color}
                      shape={agent.shape}
                      face={agent.face}
                      mood={m.error ? "sad" : undefined}
                    />
                  </span>
                )}
                <div className="msg-body">
                  {m.from && (
                    <span className="msg-from">
                      Handed over by {find(m.from)?.name ?? "a deleted agent"}
                    </span>
                  )}
                  {m.role === "assistant" &&
                    !m.error &&
                    (!!m.steps?.length || m.durationMs !== undefined) && (
                      <Activity
                        steps={m.steps ?? []}
                        live={false}
                        durationMs={m.durationMs}
                      />
                    )}
                  <div
                    className={`msg-bubble${m.pinned ? " is-pinned" : ""}`}
                    hidden={!m.text.trim() && !!m.attachments?.length}
                  >
                    {m.pinned && (
                      <span
                        className="msg-pin"
                        aria-label="Pinned"
                        title="Pinned"
                      >
                        📌
                      </span>
                    )}
                    {rawIds.has(m.id) ? (
                      <pre className="msg-raw">{m.text}</pre>
                    ) : (
                      <Markdown text={m.text} />
                    )}
                  </div>
                  {m.role === "assistant" && <FileCards text={m.text} />}
                  {m.role === "user" && !!m.attachments?.length && (
                    <FileCards text={m.attachments.join("\n")} />
                  )}
                  {m.reaction && m.role !== "user" && (
                    <button
                      type="button"
                      className="msg-reaction"
                      aria-label={`Remove reaction ${m.reaction}`}
                      title="Remove reaction"
                      onClick={() => onMark?.(m.id, { reaction: null })}
                    >
                      {m.reaction}
                    </button>
                  )}
                  <div className="msg-meta">
                    <MessageActions
                      message={m}
                      raw={rawIds.has(m.id)}
                      onReact={(emoji) => onMark?.(m.id, { reaction: emoji })}
                      onPin={(pinned) => onMark?.(m.id, { pinned })}
                      onReply={() => {
                        const quote = m.text
                          .trim()
                          .split("\n")
                          .slice(0, 4)
                          .map((line) => `> ${line}`)
                          .join("\n");
                        setDraft((d) => `${quote}\n\n${d}`);
                        input.current?.focus();
                      }}
                      onToggleRaw={() =>
                        setRawIds((set) => {
                          const next = new Set(set);
                          if (next.has(m.id)) next.delete(m.id);
                          else next.add(m.id);
                          return next;
                        })
                      }
                    />
                    {m.error && (
                      <button
                        type="button"
                        className="msg-action"
                        onClick={onOpenSettings}
                      >
                        Open Settings
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
            {live && (
              <li className="msg msg-assistant msg-live">
                <span className="msg-avatar" aria-hidden="true">
                  <AgentIcon
                    color={agent.color}
                    shape={agent.shape}
                    mood="thinking"
                  />
                </span>
                <div className="msg-body">
                  {!!live.steps?.length && <Activity steps={live.steps} live />}
                  {live.text ? (
                    <div className="msg-bubble">
                      <Markdown
                        text={hideMemoryLines(live.text).replace(
                          /\n?\s*HANDOFF\s*->[^\n]*$/i,
                          "",
                        )}
                      />
                    </div>
                  ) : (
                    !live.steps?.length && (
                      <span
                        className="thinking-line"
                        style={{ "--agent": agent.color } as CSSProperties}
                        aria-label={`${agent.name} is thinking`}
                      >
                        <span className="thinking-dots" aria-hidden="true">
                          <i />
                          <i />
                          <i />
                        </span>
                        Thinking it through
                      </span>
                    )
                  )}
                </div>
              </li>
            )}
          </ol>
        )}
        {approvals.map((a) => (
          <ApprovalCard
            key={a.id}
            who={agent.name}
            approval={a}
            onDecide={(allow, all) => onApprove?.(a.id, allow, all)}
          />
        ))}
      </div>

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {(pastes.length > 0 || files.length > 0) && (
          <div className="paste-chips">
            {files.map((f) => (
              <span key={f.path} className="paste-chip" title={f.path}>
                <span className="paste-chip-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Zm0 0v5h5" />
                  </svg>
                </span>
                <span className="paste-chip-text">
                  <strong>{f.name}</strong>
                  <small>
                    {(f.ext || "file").toUpperCase()}, {sizeLabel(f.size)}
                  </small>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  title="Remove file"
                  onClick={() =>
                    setFiles((list) => list.filter((x) => x.path !== f.path))
                  }
                >
                  ×
                </button>
              </span>
            ))}
            {pastes.map((p) => (
              <span
                key={p.id}
                className="paste-chip"
                title={p.text.slice(0, 400)}
              >
                <span className="paste-chip-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M8 4h8a2 2 0 0 1 2 2v14H6V6a2 2 0 0 1 2-2ZM9 9h6M9 13h6M9 17h4" />
                  </svg>
                </span>
                <span className="paste-chip-text">
                  <strong>PASTED</strong>
                  <small>
                    {p.lines} {p.lines === 1 ? "line" : "lines"},{" "}
                    {sizeLabel(p.size)}
                  </small>
                </span>
                <button
                  type="button"
                  aria-label="Remove pasted text"
                  title="Remove pasted text"
                  onClick={() =>
                    setPastes((list) => list.filter((x) => x.id !== p.id))
                  }
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        <details className="composer-tools">
          <summary aria-label="Message shortcuts" title="Message shortcuts">
            +
          </summary>
          <div className="composer-tools-menu">
            {[
              [
                "Attach files",
                "M8 12.5 14 6.5a3 3 0 0 1 4.2 4.2l-7.4 7.4a5 5 0 0 1-7-7L11 4",
              ],
              [
                "Work until done",
                "M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18M12 7a5 5 0 1 1 0 10a5 5 0 1 1 0-10M12 10.6a1.4 1.4 0 1 1 0 2.8a1.4 1.4 0 1 1 0-2.8",
              ],
              [
                "Teach a task",
                "M3 9l9-5 9 5-9 5ZM7 11.5V16c0 1.5 2.2 3 5 3s5-1.5 5-3v-4.5",
              ],
            ].map(([label, d]) => (
              <button
                key={label}
                type="button"
                className={
                  label === "Work until done" && untilDone ? "is-on" : undefined
                }
                onClick={(e) => {
                  closeTools(e.currentTarget);
                  if (label === "Attach files") void attach();
                  else if (label === "Work until done") {
                    setUntilDone(true);
                    input.current?.focus();
                  } else {
                    setDraft((d) =>
                      /^\s*\/learn\b/i.test(d)
                        ? d
                        : `/learn ${d}`.trimEnd() + " ",
                    );
                    input.current?.focus();
                  }
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={d} />
                </svg>
                {label}
              </button>
            ))}
          </div>
        </details>
        {untilDone && (
          <span className="mode-chip">
            Work until done
            <button
              type="button"
              aria-label="Turn off Work until done"
              title="Turn off Work until done"
              onClick={() => {
                setUntilDone(false);
                input.current?.focus();
              }}
            >
              ×
            </button>
          </span>
        )}
        <textarea
          ref={input}
          rows={1}
          value={draft}
          placeholder={`Message ${agent.name}`}
          aria-label={`Message ${agent.name}`}
          onChange={(e) => setDraft(e.target.value)}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text");
            const lines = text.split("\n").length;
            if (text.length < LONG_PASTE_CHARS && lines < LONG_PASTE_LINES)
              return;
            e.preventDefault();
            setPastes((list) => [
              ...list,
              {
                id: ++pasteId.current,
                text,
                lines,
                size: new Blob([text]).size,
              },
            ]);
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              submit();
            }
          }}
        />
        {live ? (
          <button
            type="button"
            className="send stop"
            onClick={onStop}
            aria-label="Stop"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="7" y="7" width="10" height="10" rx="2" />
            </svg>
          </button>
        ) : (
          <>
            <VoiceButton
              onText={(text) => {
                setDraft((d) => (d.trim() ? `${d.trimEnd()} ${text}` : text));
                input.current?.focus();
              }}
            />
            <button
              type="submit"
              className="send"
              disabled={!draft.trim() && !pastes.length && !files.length}
              aria-label="Send"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 19V5M6 11l6-6 6 6" />
              </svg>
            </button>
          </>
        )}
      </form>
      <p className="composer-hint">
        Enter to send · Shift+Enter for a new line
      </p>
    </section>
  );
}
