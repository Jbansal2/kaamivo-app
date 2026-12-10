import { useState } from "react";
import type { Agent, AgentId } from "@shared/agents";
import type { Group } from "@shared/types";
import { api } from "./api";
import AgentIcon from "./bots/AgentIcon";

/**
 * + → New group chat, like OpenMausBot: just tick the agents. The chat is
 * named after them ("Kabir, Meera, Rohan +2"); rename it any time.
 */
export default function NewGroupDialog({
  agents,
  onCreated,
  onClose,
}: {
  agents: Agent[];
  onCreated: (group: Group) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<AgentId[]>([]);
  const [error, setError] = useState("");
  const [find, setFind] = useState("");
  const q = find.trim().toLowerCase();
  const shown = q
    ? agents.filter((a) => `${a.name} ${a.title}`.toLowerCase().includes(q))
    : agents;
  const toggle = (id: AgentId) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <div
      className="market-overlay group-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        className="group-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="New group chat"
        onSubmit={async (e) => {
          e.preventDefault();
          if (picked.length < 2) return;
          try {
            onCreated(await api().groups.create({ members: picked }));
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message.replace(
                    /^Error invoking remote method '[^']+': (Error: )?/,
                    "",
                  )
                : "Couldn't create it.",
            );
          }
        }}
      >
        <header>
          <h2>New group chat</h2>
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
                  <AgentIcon color={a.color} shape={a.shape} />
                </span>
                <strong>{a.name}</strong>
                <small>{a.title}</small>
                <input
                  type="checkbox"
                  aria-label={a.name}
                  checked={picked.includes(a.id)}
                  onChange={() => toggle(a.id)}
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
          {picked.length < 2 && (
            <p className="gd-hint">Pick at least two agents.</p>
          )}
          <button
            type="submit"
            className="gd-create is-wide"
            disabled={picked.length < 2}
          >
            Create group chat
          </button>
        </footer>
      </form>
    </div>
  );
}
