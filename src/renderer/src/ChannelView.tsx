import { Loading } from "./Login";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Agent, AgentId } from "@shared/agents";
import type {
  Approval,
  ChatMessage,
  Group,
  ThreadSummary,
} from "@shared/types";
import { hideMemoryLines } from "@shared/memory";
import type { Live } from "./App";
import Activity from "./Activity";
import ApprovalCard from "./ApprovalCard";
import FileCards from "./FileCards";
import AgentIcon from "./bots/AgentIcon";
import Markdown from "./Markdown";
import VoiceButton from "./VoiceButton";
import { useDismiss } from "./useDismiss";

const ago = (iso: string | null) => {
  if (!iso) return "";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString([], {
    day: "numeric",
    month: "short",
  });
};

const face = (a?: Agent) => (
  <AgentIcon color={a?.color ?? "#71717a"} shape={a?.shape ?? "square"} />
);

/** The box at the bottom: "Start a thread in Everyone" / "Message Everyone". */
function Composer({
  placeholder,
  busy,
  onSend,
  onStop,
}: {
  placeholder: string;
  busy: boolean;
  onSend: (text: string) => void;
  onStop?: () => void;
}) {
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const submit = () => {
    const text = draft.trim();
    if (!text || busy) return;
    onSend(text);
    setDraft("");
  };
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <textarea
        ref={input}
        rows={1}
        value={draft}
        aria-label={placeholder}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
      />
      {busy && onStop ? (
        <button
          type="button"
          className="send stop"
          onClick={onStop}
          aria-label="Stop the team"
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
            disabled={!draft.trim()}
            aria-label="Send"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 19V5M6 11l6-6 6 6" />
            </svg>
          </button>
        </>
      )}
    </form>
  );
}

/** Click the faces in the header: tick who's in this channel. */
function ManageMembers({
  group,
  agents,
  onSave,
  onClose,
}: {
  group: Group;
  agents: Agent[];
  onSave: (members: AgentId[]) => Promise<void>;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<AgentId[]>(group.members);
  const [error, setError] = useState("");
  const [find, setFind] = useState("");
  const q = find.trim().toLowerCase();
  const shown = q
    ? agents.filter((a) => `${a.name} ${a.title}`.toLowerCase().includes(q))
    : agents;
  const min = group.everyone ? 1 : 2;
  return (
    <div
      className="market-overlay group-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="group-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Manage Members"
      >
        <header>
          <div>
            <h2>Manage Members</h2>
            <small className="gd-sub">{group.name}</small>
          </div>
        </header>
        {agents.length > 6 && (
          <input
            className="gd-find"
            type="search"
            placeholder="Find an agent"
            aria-label="Find an agent"
            autoFocus
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
        )}
        <ul className="gd-agents">
          {shown.map((a) => (
            <li key={a.id}>
              <label>
                <span className="gd-icon" aria-hidden="true">
                  {face(a)}
                </span>
                <strong>{a.name}</strong>
                <small>{a.title}</small>
                <input
                  type="checkbox"
                  aria-label={a.name}
                  checked={picked.includes(a.id)}
                  onChange={() =>
                    setPicked((p) =>
                      p.includes(a.id)
                        ? p.filter((x) => x !== a.id)
                        : [...p, a.id],
                    )
                  }
                />
              </label>
            </li>
          ))}
        </ul>
        {error && (
          <p className="login-error" role="alert">
            {error}
          </p>
        )}
        <footer>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="gd-create"
            disabled={picked.length < min}
            onClick={async () => {
              try {
                await onSave(picked);
                onClose();
              } catch {
                setError("Couldn't save the members.");
              }
            }}
          >
            Save · {picked.length} {picked.length === 1 ? "agent" : "agents"}
          </button>
        </footer>
      </div>
    </div>
  );
}

/** The right-side panel: one thread, its replies and its own box. */
function ThreadPanel({
  group,
  thread,
  agents,
  messages,
  loading,
  live,
  approvals,
  onApprove,
  onSend,
  onStop,
  onUpdate,
  onClose,
}: {
  group: Group;
  thread: ThreadSummary;
  agents: Agent[];
  messages: ChatMessage[];
  /** messages still on their way */
  loading?: boolean;
  live?: Live;
  approvals: Approval[];
  onApprove?: (id: string, allow: boolean, all?: boolean | "always") => void;
  onSend: (text: string) => void;
  onStop: () => void;
  onUpdate: (patch: {
    title?: string;
    pinned?: boolean;
    archived?: boolean;
  }) => void;
  onClose: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(thread.title);
  const [note, setNote] = useState("");
  const menuWrap = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useDismiss(menuWrap, menu, () => setMenu(false));
  const byId = new Map(agents.map((a) => [a.id, a]));
  const speaker = live?.speaker ? byId.get(live.speaker) : undefined;

  useEffect(() => setTitle(thread.title), [thread.title]);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, live?.text, live?.speaker, approvals.length]);

  const markdown = () =>
    [
      `# ${thread.title}`,
      "",
      ...messages.map((m) =>
        m.role === "user"
          ? `**You:** ${m.text}`
          : `**${byId.get(m.speaker ?? "")?.name ?? "Agent"}:** ${m.text}`,
      ),
    ].join("\n\n");
  const flash = (text: string) => {
    setNote(text);
    window.setTimeout(() => setNote(""), 1500);
  };

  return (
    <aside className="thread-panel" aria-label={`Thread: ${thread.title}`}>
      <header className="thread-head">
        <div className="thread-title">
          {renaming ? (
            <input
              autoFocus
              aria-label="Thread title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => {
                setRenaming(false);
                if (title.trim() && title !== thread.title)
                  onUpdate({ title: title.trim() });
              }}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            />
          ) : (
            <h2>
              {thread.pinned && <span aria-label="Pinned">📌 </span>}
              {thread.title}
            </h2>
          )}
          <small>{group.name}</small>
        </div>
        {note && (
          <span className="rt-note" role="status">
            {note}
          </span>
        )}
        <div className="group-menu-wrap" ref={menuWrap}>
          <button
            type="button"
            className="rt-icon"
            aria-label="Thread options"
            aria-expanded={menu}
            onClick={() => setMenu((m) => !m)}
          >
            •••
          </button>
          {menu && (
            <div className="rt-pop group-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  setRenaming(true);
                }}
              >
                Rename thread
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  onUpdate({ pinned: !thread.pinned });
                }}
              >
                {thread.pinned ? "Unpin" : "Pin"}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  onClose();
                }}
              >
                Close
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  onUpdate({ archived: !thread.archived });
                  if (!thread.archived) onClose();
                }}
              >
                {thread.archived ? "Unarchive" : "Archive"}
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={async () => {
                  setMenu(false);
                  try {
                    await navigator.clipboard.writeText(markdown());
                    flash("Copied");
                  } catch {
                    flash("Couldn't copy");
                  }
                }}
              >
                Copy as Markdown
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob([markdown()], { type: "text/markdown" }),
                  );
                  a.download = `${thread.title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "thread"}.md`;
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
              >
                Download as .md
              </button>
            </div>
          )}
        </div>
        <button
          type="button"
          className="rt-icon"
          aria-label="Close thread"
          onClick={onClose}
        >
          ×
        </button>
      </header>

      <div className="chat-scroll thread-scroll" ref={scroller}>
        {loading && <Loading />}
        <ol className="messages" aria-live="polite">
          {messages.map((m) => {
            if (m.role === "user")
              return (
                <li key={m.id} className="msg msg-user">
                  <div className="msg-body">
                    <div className="msg-bubble">
                      <Markdown text={m.text} />
                    </div>
                  </div>
                </li>
              );
            const a = byId.get(m.speaker ?? "");
            const next = m.handoff ? byId.get(m.handoff.to) : undefined;
            return (
              <li
                key={m.id}
                className={`msg msg-assistant${m.error ? " msg-error" : ""}`}
              >
                <div className="msg-body">
                  <span
                    className="thread-who"
                    style={
                      { "--agent": a?.color ?? "#a1a1aa" } as CSSProperties
                    }
                  >
                    <span className="thread-who-face" aria-hidden="true">
                      {face(a)}
                    </span>
                    {a?.name ?? "A deleted agent"}
                  </span>
                  {(!!m.steps?.length || m.durationMs !== undefined) &&
                    !m.error && (
                      <Activity
                        steps={m.steps ?? []}
                        live={false}
                        durationMs={m.durationMs}
                      />
                    )}
                  <div className="msg-bubble">
                    <Markdown text={m.text} />
                  </div>
                  <FileCards text={m.text} />
                  {next && (
                    <p className="group-handoff">
                      <span aria-hidden="true">↪</span> Handed over to{" "}
                      <strong>{next.name}</strong>: {m.handoff!.note}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
          {live && (
            <li className="msg msg-assistant msg-live">
              <div className="msg-body">
                <span
                  className="thread-who"
                  style={
                    { "--agent": speaker?.color ?? "#a1a1aa" } as CSSProperties
                  }
                >
                  <span className="thread-who-face" aria-hidden="true">
                    {face(speaker)}
                  </span>
                  {speaker?.name ?? "Team"}
                </span>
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
                      style={
                        {
                          "--agent": speaker?.color ?? "#a1a1aa",
                        } as CSSProperties
                      }
                      aria-label={`${speaker?.name ?? "The team"} is thinking`}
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
        {approvals.map((ap) => (
          <ApprovalCard
            key={ap.id}
            who={speaker?.name ?? "A teammate"}
            approval={ap}
            onDecide={(allow, all) => onApprove?.(ap.id, allow, all)}
          />
        ))}
      </div>
      <Composer
        placeholder={`Message ${group.name}`}
        busy={!!live}
        onSend={onSend}
        onStop={onStop}
      />
    </aside>
  );
}

/**
 * A channel, like OpenMausBot's "Everyone": every message starts a thread.
 * The channel lists the threads ("1 reply · Last reply just now"); a thread
 * opens on the right, where the team answers and hands over.
 */
export default function ChannelView({
  group,
  agents,
  threads,
  threadsLoading,
  threadLoading,
  openThread,
  threadMessages,
  live,
  liveThreads,
  approvals,
  onApprove,
  onOpenThread,
  onSend,
  onStop,
  onUpdateThread,
  onSaveMembers,
  onRename,
  onDelete,
}: {
  group: Group;
  agents: Agent[];
  threads: ThreadSummary[];
  /** the thread list hasn't arrived yet */
  threadsLoading?: boolean;
  /** the open thread's messages haven't arrived yet */
  threadLoading?: boolean;
  /** the thread showing on the right, if any */
  openThread: string | null;
  threadMessages: ChatMessage[];
  live?: Live;
  /** threads where the team is working right now */
  liveThreads: Set<string>;
  approvals: Approval[];
  onApprove?: (id: string, allow: boolean, all?: boolean | "always") => void;
  onOpenThread: (id: string | null) => void;
  onSend: (text: string, threadId?: string) => void;
  onStop: (threadId: string) => void;
  onUpdateThread: (
    threadId: string,
    patch: { title?: string; pinned?: boolean; archived?: boolean },
  ) => void;
  onSaveMembers: (members: AgentId[]) => Promise<void>;
  /** a new name; "" goes back to one made from the members */
  onRename?: (name: string) => Promise<void>;
  onDelete: () => void;
}) {
  const [manage, setManage] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState("");
  const finishRename = async () => {
    if (!renaming) return;
    setRenaming(false);
    const next = draftName.trim();
    if (next !== group.name) await onRename?.(next);
  };
  const [showArchived, setShowArchived] = useState(false);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const menuWrap = useRef<HTMLDivElement>(null);
  useDismiss(menuWrap, menu, () => setMenu(false));
  const list = useRef<HTMLDivElement>(null);
  const byId = new Map(agents.map((a) => [a.id, a]));
  const members = group.members
    .map((id) => byId.get(id))
    .filter((a): a is Agent => !!a);
  const thread = threads.find((t) => t.id === openThread);
  const shown = threads
    .filter((t) => !!t.archived === showArchived)
    .sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        a.createdAt.localeCompare(b.createdAt),
    );
  const archivedCount = threads.filter((t) => t.archived).length;

  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [threads.length]);

  return (
    <div className={`channel-layout${thread ? " has-thread" : ""}`}>
      <section className="channel" aria-label={`${group.name} channel`}>
        <header className="channel-head">
          {renaming ? (
            <input
              className="channel-rename"
              aria-label="Group chat name"
              autoFocus
              maxLength={60}
              value={draftName}
              placeholder="Name it after its members"
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={() => void finishRename()}
              onKeyDown={(e) => {
                if (e.key === "Enter") void finishRename();
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setRenaming(false);
                }
              }}
            />
          ) : (
            <h2>{group.name}</h2>
          )}
          <div className="channel-actions">
            <button
              type="button"
              className="channel-faces"
              aria-label={`Manage members (${members.length})`}
              title="Manage members"
              onClick={() => setManage(true)}
            >
              {members.slice(0, 3).map((a) => (
                <span key={a.id}>{face(a)}</span>
              ))}
              {members.length > 3 && <em>+{members.length - 3}</em>}
            </button>
            {!group.everyone && (
              <div className="group-menu-wrap" ref={menuWrap}>
                <button
                  type="button"
                  className="rt-icon"
                  aria-label="Channel options"
                  aria-expanded={menu}
                  onClick={() => setMenu((m) => !m)}
                >
                  •••
                </button>
                {menu && (
                  <div className="rt-pop group-menu" role="menu">
                    {onRename && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenu(false);
                          setDraftName(group.name);
                          setRenaming(true);
                        }}
                      >
                        Rename group chat
                      </button>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenu(false);
                        setConfirm(true);
                      }}
                    >
                      Delete group chat
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>
        {confirm && (
          <div
            className="group-confirm"
            role="alertdialog"
            aria-label="Confirm"
          >
            <span>
              Delete {group.name}? The agents stay; only this chat goes.
            </span>
            <button
              type="button"
              className="rt-delete"
              onClick={() => {
                setConfirm(false);
                onDelete();
              }}
            >
              Delete
            </button>
            <button
              type="button"
              className="rt-test"
              onClick={() => setConfirm(false)}
            >
              Cancel
            </button>
          </div>
        )}

        <div className="channel-scroll" ref={list}>
          {shown.length === 0 && threadsLoading && <Loading />}
          {shown.length === 0 && !threadsLoading && (
            <p className="channel-empty">
              {showArchived
                ? "No archived threads."
                : "No threads yet. Write below to start one."}
            </p>
          )}
          <ul className="thread-list" aria-label="Threads">
            {shown.map((t) => {
              const repliers = t.repliers
                .map((id) => byId.get(id))
                .filter((a): a is Agent => !!a);
              const working = liveThreads.has(t.id);
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    className={`thread-card${t.id === openThread ? " is-open" : ""}`}
                    aria-label={`Open thread: ${t.title}`}
                    onClick={() => onOpenThread(t.id)}
                  >
                    <span className="thread-you" aria-hidden="true">
                      Y
                    </span>
                    <span className="thread-card-body">
                      <span className="thread-card-top">
                        <strong>You</strong>
                        <small>{ago(t.createdAt)}</small>
                        {t.pinned && <small aria-label="Pinned">📌</small>}
                      </span>
                      <span className="thread-card-text">{t.firstText}</span>
                      <span className="thread-card-meta">
                        <span className="thread-card-faces" aria-hidden="true">
                          {repliers.slice(0, 4).map((a) => (
                            <span key={a.id}>{face(a)}</span>
                          ))}
                        </span>
                        {working ? (
                          <em>Team is working…</em>
                        ) : t.replies ? (
                          <>
                            <b>
                              {t.replies}{" "}
                              {t.replies === 1 ? "reply" : "replies"}
                            </b>
                            <small>Last reply {ago(t.lastReplyAt)}</small>
                          </>
                        ) : (
                          <small>No replies yet</small>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {archivedCount > 0 && (
            <button
              type="button"
              className="link-btn channel-archived"
              onClick={() => setShowArchived((s) => !s)}
            >
              {showArchived
                ? "Back to threads"
                : `Archived threads (${archivedCount})`}
            </button>
          )}
        </div>
        <Composer
          placeholder={`Start a thread in ${group.name}`}
          busy={false}
          onSend={(text) => onSend(text)}
        />
      </section>

      {thread && (
        <ThreadPanel
          key={thread.id}
          group={group}
          thread={thread}
          agents={agents}
          messages={threadMessages}
          loading={threadLoading}
          live={live}
          approvals={approvals}
          onApprove={onApprove}
          onSend={(text) => onSend(text, thread.id)}
          onStop={() => onStop(thread.id)}
          onUpdate={(patch) => onUpdateThread(thread.id, patch)}
          onClose={() => onOpenThread(null)}
        />
      )}

      {manage && (
        <ManageMembers
          group={group}
          agents={agents}
          onSave={onSaveMembers}
          onClose={() => setManage(false)}
        />
      )}
    </div>
  );
}
