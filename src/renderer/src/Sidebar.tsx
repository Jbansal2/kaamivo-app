import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { Agent, AgentId } from "@shared/agents";
import type { ChatMessage, Group } from "@shared/types";
import type { Live } from "./App";
import AgentIcon from "./bots/AgentIcon";
import { useDismiss } from "./useDismiss";
import AgentRowMenu from "./AgentRowMenu";
import { modelName } from "./modelName";
import type { ModelChoice } from "@shared/models";
import { providerById } from "@shared/models";
import ProviderLogo from "./ProviderLogo";

const PIN_KEY = "kaamivo.pinnedAgents";
function readPins(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PIN_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function savePins(ids: string[]) {
  try {
    localStorage.setItem(PIN_KEY, JSON.stringify(ids));
  } catch {
    // storage blocked: pins last until the app restarts
  }
}

function preview(messages: ChatMessage[] | undefined, fallback: string) {
  const last = messages?.[messages.length - 1];
  if (!last) return fallback;
  const text = last.text
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return last.role === "user" ? `You: ${text}` : text;
}

export default function Sidebar({
  agents,
  creating,
  onNew,
  active,
  histories,
  live,
  unread,
  onChoose,
  inboxActive,
  inboxCount,
  onInbox,
  onTemplates,
  defaultProvider,
  defaultModel,
  onRename,
  onToggleUnread,
  onDelete,
  footer,
  groups = [],
  activeGroup = null,
  onChooseGroup,
  onNewGroup,
  onNewThread,
  groupPreviews = {},
}: {
  agents: Agent[];
  creating: boolean;
  onNew: () => void;
  active: AgentId | null;
  histories: Partial<Record<AgentId, ChatMessage[]>>;
  live: Partial<Record<AgentId, Live>>;
  unread: Set<AgentId>;
  onChoose: (agent: AgentId) => void;
  inboxActive: boolean;
  inboxCount: number;
  onInbox: () => void;
  onTemplates: () => void;
  /** provider of the default model, for agents without their own */
  defaultProvider: string;
  defaultModel: ModelChoice;
  onRename: (agent: AgentId, name: string) => Promise<void>;
  onToggleUnread: (agent: AgentId) => void;
  onDelete: (agent: AgentId) => void;
  footer?: ReactNode;
  /** team chats ("channels") */
  groups?: Group[];
  activeGroup?: string | null;
  onChooseGroup?: (id: string) => void;
  onNewGroup?: () => void;
  /** Everyone's "+": start a new thread there */
  onNewThread?: (id: string) => void;
  /** each channel's latest thread title, shown under its name */
  groupPreviews?: Record<string, string>;
}) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const newWrap = useRef<HTMLDivElement>(null);
  const closeNew = useCallback(() => setNewOpen(false), []);
  useDismiss(newWrap, newOpen, closeNew);
  const activeAgent = agents.find((a) => a.id === active);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey &&
        event.key.toLowerCase() === "n"
      ) {
        event.preventDefault();
        onNew();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [onNew]);
  const [pins, setPins] = useState<string[]>(readPins);
  const [renaming, setRenaming] = useState<AgentId | null>(null);
  const [draftName, setDraftName] = useState("");
  const q = query.trim().toLowerCase();
  const matched = q
    ? agents.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          a.title.toLowerCase().includes(q) ||
          a.purpose.toLowerCase().includes(q),
      )
    : agents;
  // pinned agents first, in the order they were pinned
  const shown = [
    ...pins
      .map((id) => matched.find((a) => a.id === id))
      .filter((a): a is Agent => !!a),
    ...matched.filter((a) => !pins.includes(a.id)),
  ];
  const togglePin = (id: AgentId) => {
    const next = pins.includes(id)
      ? pins.filter((x) => x !== id)
      : [...pins, id];
    setPins(next);
    savePins(next);
  };
  const finishRename = async (agent: Agent) => {
    const clean = draftName.trim();
    setRenaming(null);
    if (clean && clean !== agent.name) await onRename(agent.id, clean);
  };

  const shownGroups = groups.filter((g) => !g.everyone);

  return (
    <aside className="sidebar" aria-label="Your agents">
      <div className="sidebar-top">
        <button
          type="button"
          className={`sidebar-icon${searching ? " is-active" : ""}`}
          aria-label="Search"
          aria-expanded={searching}
          title="Search agents"
          onClick={() => {
            if (searching) setQuery("");
            setSearching(!searching);
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m20 20-4.2-4.2" />
          </svg>
        </button>
        <div className="new-menu-wrap" ref={newWrap}>
          <button
            type="button"
            className={`sidebar-icon${newOpen ? " is-active" : ""}`}
            aria-label="New"
            aria-haspopup="menu"
            aria-expanded={newOpen}
            title="New"
            onClick={() => setNewOpen(!newOpen)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          {newOpen && (
            <div className="new-menu" role="menu" aria-label="New">
              <button
                type="button"
                role="menuitem"
                aria-disabled="true"
                title="Coming soon"
                onClick={(e) => e.preventDefault()}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 20h4L19 9l-4-4L4 16Z" />
                </svg>
                <span>
                  New conversation
                  {activeAgent ? ` with ${activeAgent.name}` : ""}
                </span>
                <small>Soon</small>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setNewOpen(false);
                  onNew();
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="5" y="7" width="14" height="12" rx="3" />
                  <path d="M12 3v4M9 11v4m6-4v4" />
                </svg>
                <span>New agent</span>
                <kbd>Ctrl+N</kbd>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setNewOpen(false);
                  onNewGroup?.();
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="9" cy="8" r="3.5" />
                  <path d="M2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.4 3.5 5.2" />
                </svg>
                <span>New group chat</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setNewOpen(false);
                  onTemplates();
                }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="4" y="4" width="7" height="7" rx="1.5" />
                  <rect x="13" y="4" width="7" height="7" rx="1.5" />
                  <rect x="4" y="13" width="7" height="7" rx="1.5" />
                  <rect x="13" y="13" width="7" height="7" rx="1.5" />
                </svg>
                <span>Templates</span>
              </button>
            </div>
          )}
        </div>
      </div>
      {searching && (
        <label className="sidebar-search">
          <span className="sr-only">Search agents</span>
          <input
            type="search"
            placeholder="Search agents"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setQuery("");
                setSearching(false);
              }
            }}
          />
        </label>
      )}
      <button
        type="button"
        className={`inbox-row${inboxActive ? " is-active" : ""}`}
        aria-current={inboxActive ? "page" : undefined}
        onClick={onInbox}
      >
        <span className="inbox-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 13.5 6.3 6.2A2 2 0 0 1 8.2 5h7.6a2 2 0 0 1 1.9 1.2L20 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
            <path d="M4 13.5h4.5l1 2h5l1-2H20" />
          </svg>
        </span>
        <strong>Inbox</strong>
        {inboxCount > 0 && (
          <span className="inbox-count" aria-label={`${inboxCount} waiting`}>
            {inboxCount}
          </span>
        )}
      </button>
      {agents.length === 0 && (
        <button
          type="button"
          className={`agent-row new-agent-row${creating ? " is-active" : ""}`}
          aria-current={creating ? "page" : undefined}
          onClick={onNew}
        >
          <span className="new-agent-plus" aria-hidden="true">
            <AgentIcon color="#29bca1" shape="square" active />
          </span>
          <strong>Create your first agent</strong>
        </button>
      )}
      {/* the built-in "Everyone" channel isn't listed */}
      <nav className="agent-list" aria-label="Agents">
        {shownGroups.length > 0 && !q && (
          <div className="group-list" role="group" aria-label="Team chats">
            {shownGroups.map((g) => {
              const key = `g:${g.id}`;
              const members = g.members
                .map((id) => agents.find((a) => a.id === id))
                .filter((a): a is Agent => !!a);
              const busy = Object.keys(live).some((k) =>
                k.startsWith(`${key}:`),
              );
              const preview = groupPreviews[g.id];
              return (
                <div
                  key={g.id}
                  className={`group-row-wrap${activeGroup === g.id ? " is-active" : ""}`}
                >
                  <button
                    type="button"
                    className={`agent-row group-row${activeGroup === g.id ? " is-active" : ""}${unread.has(key) ? " is-unread" : ""}${g.everyone ? " is-everyone" : ""}`}
                    aria-current={activeGroup === g.id ? "page" : undefined}
                    onClick={() => onChooseGroup?.(g.id)}
                  >
                    {g.everyone || !members.length ? (
                      <span className="everyone-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <circle cx="9" cy="8" r="3.5" />
                          <path d="M2.5 20c.8-3.5 3.3-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.7 3 2.4 3.5 5.2" />
                        </svg>
                      </span>
                    ) : (
                      <span className="group-row-faces" aria-hidden="true">
                        {members.slice(0, 3).map((a) => (
                          <span key={a.id}>
                            <AgentIcon color={a.color} shape={a.shape} />
                          </span>
                        ))}
                      </span>
                    )}
                    <span className="agent-row-text">
                      <strong>{g.name}</strong>
                      {(busy || preview || !g.everyone) && (
                        <small>
                          {busy
                            ? "Team is working…"
                            : preview ||
                              members.map((a) => a.name).join(", ") ||
                              "No members yet"}
                        </small>
                      )}
                    </span>
                  </button>
                  {g.everyone && (
                    <button
                      type="button"
                      className="group-new-thread"
                      aria-label="New thread in Everyone"
                      title="New thread"
                      onClick={() => onNewThread?.(g.id)}
                    >
                      +
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {q && shown.length === 0 && (
          <p className="sidebar-empty">No agents match “{query.trim()}”.</p>
        )}
        {shown.map((agent) => {
          const busy = !!live[agent.id];
          const isUnread = unread.has(agent.id);
          const model = agent.model ?? defaultModel;
          const provider = providerById(model.provider)?.name.split(" ")[0];
          if (renaming === agent.id)
            return (
              <div key={agent.id} className="agent-row is-renaming">
                <span className="agent-avatar">
                  <AgentIcon color={agent.color} shape={agent.shape} />
                </span>
                <input
                  className="rename-input"
                  aria-label={`New name for ${agent.name}`}
                  value={draftName}
                  autoFocus
                  maxLength={40}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={() => void finishRename(agent)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") setRenaming(null);
                  }}
                />
              </div>
            );
          return (
            <div
              key={agent.id}
              className={`agent-row-wrap${active === agent.id ? " is-active" : ""}`}
            >
              <button
                type="button"
                className={`agent-row${active === agent.id ? " is-active" : ""}`}
                aria-current={active === agent.id ? "page" : undefined}
                title={`${agent.name} · Model: ${modelName(model.model)} (${provider})`}
                onClick={() => onChoose(agent.id)}
                style={{ "--agent": agent.color } as CSSProperties}
              >
                <span className={`agent-avatar${busy ? " is-working" : ""}`}>
                  <AgentIcon
                    color={agent.color}
                    shape={agent.shape}
                    face={agent.face}
                    active={active === agent.id}
                    mood={busy ? "thinking" : isUnread ? "happy" : undefined}
                  />
                  {busy && (
                    <span className="working-dot" aria-label="Working" />
                  )}
                </span>
                <span className="agent-row-text">
                  <span className="agent-row-top">
                    <strong>{agent.name}</strong>
                    {pins.includes(agent.id) && (
                      <svg
                        className="pin-mark"
                        viewBox="0 0 24 24"
                        aria-label="Pinned"
                      >
                        <path d="M9 3h6l-1 6 4 4H6l4-4ZM12 13v8" />
                      </svg>
                    )}
                  </span>
                  <span className="agent-row-preview">
                    {live[agent.id]?.steps?.some((s) => s.status === "running")
                      ? live[agent.id]!.steps!.filter(
                          (s) => s.status === "running",
                        ).slice(-1)[0].label
                      : busy
                        ? "Thinking"
                        : preview(
                            histories[agent.id],
                            agent.purpose || "Say hello to get started",
                          )}
                  </span>
                </span>
                <ProviderLogo
                  id={agent.model?.provider ?? defaultProvider}
                  className="row-provider"
                />
                {isUnread && (
                  <span className="unread-dot" aria-label="New reply" />
                )}
              </button>
              <AgentRowMenu
                agent={agent}
                pinned={pins.includes(agent.id)}
                unread={isUnread}
                onPin={() => togglePin(agent.id)}
                onToggleUnread={() => onToggleUnread(agent.id)}
                onRename={() => {
                  setDraftName(agent.name);
                  setRenaming(agent.id);
                }}
                onDelete={() => onDelete(agent.id)}
              />
            </div>
          );
        })}
      </nav>
      {footer}
    </aside>
  );
}
