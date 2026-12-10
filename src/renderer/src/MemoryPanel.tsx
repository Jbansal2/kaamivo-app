import { Loading } from "./Login";
import { useEffect, useState } from "react";
import type { Agent } from "@shared/agents";
import { MEMORY_MAX } from "@shared/memory";
import type { MemoryItem } from "@shared/types";
import { api } from "./api";
import { ago } from "./ago";

/** Agent profile → Memory: what this agent (and only this agent) remembers. */
export default function MemoryPanel({ agent }: { agent: Agent }) {
  const [items, setItems] = useState<MemoryItem[] | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    let live = true;
    setItems(null);
    setConfirmClear(false);
    void api()
      .memory.list(agent.id)
      .then((list) => live && setItems(list));
    return () => {
      live = false;
    };
  }, [agent.id]);

  const add = async () => {
    const text = draft.trim();
    if (!text) return;
    setError("");
    try {
      setItems(await api().memory.add(agent.id, text));
      setDraft("");
    } catch {
      setError("Couldn't save that. Try a shorter note.");
    }
  };

  return (
    <div className="ap-memory">
      <p className="ap-memory-intro">
        {agent.name} remembers these across chats. Other agents can't see them.
        Tell {agent.name} &ldquo;remember that…&rdquo; in chat, or add one here.
      </p>
      <form
        className="ap-memory-add"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input
          aria-label="New memory"
          placeholder="e.g. I prefer short answers in Hinglish"
          maxLength={MEMORY_MAX}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!draft.trim()}
        >
          Add
        </button>
      </form>
      {error && (
        <p className="login-error" role="alert">
          {error}
        </p>
      )}
      {items === null && <Loading />}
      {items && items.length === 0 && (
        <p className="ap-skills-empty">Nothing remembered yet.</p>
      )}
      {!!items?.length && (
        <>
          <ul className="ap-memory-list" aria-label={`${agent.name}'s memory`}>
            {[...items].reverse().map((m) => (
              <li key={m.id}>
                <span>
                  {m.text}
                  <small>{ago(m.at)}</small>
                </span>
                <button
                  type="button"
                  aria-label={`Forget: ${m.text}`}
                  title="Forget"
                  onClick={async () =>
                    setItems(await api().memory.remove(agent.id, m.id))
                  }
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          {confirmClear ? (
            <div className="ap-memory-clear">
              <span>Forget everything {agent.name} remembers?</span>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  setItems(await api().memory.clear(agent.id));
                  setConfirmClear(false);
                }}
              >
                Forget all
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="link-btn ap-memory-clear-btn"
              onClick={() => setConfirmClear(true)}
            >
              Forget all
            </button>
          )}
        </>
      )}
    </div>
  );
}
