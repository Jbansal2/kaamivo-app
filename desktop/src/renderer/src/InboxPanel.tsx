import type { CSSProperties } from "react";
import type { Agent, AgentId } from "@shared/agents";
import type { ChatMessage } from "@shared/types";
import AgentIcon from "./bots/AgentIcon";
import { ago } from "./ago";

type Item = {
  agent: Agent;
  kind: "approval" | "reply";
  text: string;
  at: string;
};

const oneLine = (text: string) =>
  text
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Things that need you: hand-offs waiting for your OK, and unread replies. */
export function inboxItems(
  agents: Agent[],
  histories: Partial<Record<AgentId, ChatMessage[]>>,
  unread: Set<AgentId>,
): Item[] {
  const items: Item[] = [];
  for (const agent of agents) {
    const messages = histories[agent.id] ?? [];
    const last = messages[messages.length - 1];
    if (unread.has(agent.id) && last)
      items.push({
        agent,
        kind: "reply",
        text: oneLine(last.text),
        at: last.at,
      });
  }
  return items.sort((a, b) => b.at.localeCompare(a.at));
}

export default function InboxPanel({
  items,
  onOpen,
  onClose,
}: {
  items: Item[];
  onOpen: (agent: AgentId) => void;
  onClose: () => void;
}) {
  return (
    <aside className="side-panel inbox-panel" aria-label="Inbox">
      <div className="sp-top">
        <span className="sp-title">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 13.5 6.3 6.2A2 2 0 0 1 8.2 5h7.6a2 2 0 0 1 1.9 1.2L20 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
            <path d="M4 13.5h4.5l1 2h5l1-2H20" />
          </svg>
          Inbox
        </span>
        <button
          type="button"
          className="ap-icon-btn"
          aria-label="Close inbox"
          title="Close"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      {items.length === 0 ? (
        <div className="inbox-empty">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 13.5 6.3 6.2A2 2 0 0 1 8.2 5h7.6a2 2 0 0 1 1.9 1.2L20 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
            <path d="M4 13.5h4.5l1 2h5l1-2H20" />
          </svg>
          <strong>Nothing for you yet.</strong>
          <p>
            When an agent needs your OK, or replies while you are in another
            chat, it shows up here.
          </p>
        </div>
      ) : (
        <ul className="inbox-list">
          {items.map((item) => (
            <li key={`${item.agent.id}-${item.kind}-${item.at}`}>
              <button
                type="button"
                className="inbox-item"
                style={{ "--agent": item.agent.color } as CSSProperties}
                onClick={() => onOpen(item.agent.id)}
              >
                <span className="inbox-avatar" aria-hidden="true">
                  <AgentIcon
                    color={item.agent.color}
                    shape={item.agent.shape}
                    mood={item.kind === "approval" ? "thinking" : "happy"}
                  />
                </span>
                <span className="inbox-text">
                  <span className="inbox-top">
                    <strong>{item.agent.name}</strong>
                    <small>{ago(item.at)}</small>
                  </span>
                  <span className="inbox-line">
                    {item.kind === "approval" && (
                      <em className="inbox-tag">Needs your OK</em>
                    )}
                    {item.text}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
