import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Agent, NewAgent } from "@shared/agents";
import { CATALOG } from "./agentCatalog";
import AgentIcon from "./bots/AgentIcon";
import { MARKET_ITEMS, type MarketTab } from "./MarketplaceNav";
import SkillsList from "./SkillsList";
import { Loading, Spinner } from "./Login";
import { appLogos } from "./appLogos";
import { api } from "./api";
import McpServersPanel from "./McpServersPanel";
import { apps } from "@shared/apps";
import type { AppsStatus } from "@shared/types";

const categories = ["All", ...new Set(apps.map((app) => app[1]))];

/** The marketplace: ready-made agents to add, and apps to connect. */
export default function AppsView({
  tab,
  onTab,
  onClose,
  onAddAgent,
  onAddTeam,
  agents,
  onToggleSkill,
}: {
  tab: MarketTab;
  onTab: (tab: MarketTab) => void;
  onClose: () => void;
  onAddAgent: (agent: NewAgent) => Promise<void>;
  /** make every agent of a team and a team chat for them */
  onAddTeam?: (team: string, agents: NewAgent[]) => Promise<void>;
  agents: Agent[];
  onToggleSkill: (
    agentId: string,
    skillId: string,
    on: boolean,
  ) => Promise<void>;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const [agentCategory, setAgentCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [connectedOnly, setConnectedOnly] = useState(false);
  const [notice, setNotice] = useState("");
  const [status, setStatus] = useState<AppsStatus | null>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [showMcp, setShowMcp] = useState(false);
  useEffect(() => {
    void api().apps.status().then(setStatus);
  }, []);
  const connected = status?.connected ?? {};
  const cleanError = (err: unknown) =>
    err instanceof Error
      ? err.message.replace(
          /^Error invoking remote method '[^']+': (Error: )?/,
          "",
        )
      : "That didn't work.";
  const connect = async (name: string) => {
    if (!status) return;
    if (!status.composioReady && !status.available.includes(name)) {
      setNotice(
        `To connect ${name}, add a Composio key in Settings → AI → Other services. Composio runs the sign-in for Google, Slack, Notion and 250+ other apps, so you just press Connect.`,
      );
      dialog.current?.showModal();
      return;
    }
    if (!status.composioReady && !status.googleReady) {
      setNotice(
        `${name} can't be connected in this build yet: Google sign-in isn't set up. (For the app owner: add MAIN_VITE_GOOGLE_CLIENT_ID to desktop/.env and rebuild.)`,
      );
      dialog.current?.showModal();
      return;
    }
    setConnecting(name);
    try {
      setStatus(await api().apps.connect(name));
    } catch (err) {
      const message = cleanError(err);
      if (!/cancelled/i.test(message)) {
        setNotice(message);
        dialog.current?.showModal();
      }
    } finally {
      setConnecting(null);
    }
  };
  const disconnect = async (name: string) => {
    setStatus(await api().apps.disconnect(name));
  };
  const dialog = useRef<HTMLDialogElement>(null);
  // each section starts with an empty search
  useEffect(() => setQuery(""), [tab]);
  // Escape closes the marketplace (unless the small notice is open)
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !dialog.current?.open) onClose();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [onClose]);
  const shown = apps.filter(
    ([name, group, description]) =>
      (!connectedOnly || !!connected[name]) &&
      (connectedOnly || category === "All" || category === group) &&
      `${name} ${description}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const groups = [...new Set(shown.map((app) => app[1]))];
  const agentsShown = CATALOG.filter(
    (c) => agentCategory === "All" || agentCategory === c.label,
  )
    .flatMap((c) => c.agents)
    .filter((a) =>
      `${a.name} ${a.title} ${a.blurb}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    ).length;
  return (
    <section
      className="apps-view"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apps-heading"
    >
      <header className="apps-heading">
        <div className="apps-title">
          <h1 id="apps-heading">
            {tab === "apps" ? "Apps" : tab === "agents" ? "Agents" : "Skills"}
          </h1>
          <nav className="market-tabs" aria-label="Marketplace sections">
            {MARKET_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={tab === item.id ? "is-active" : ""}
                aria-current={tab === item.id ? "page" : undefined}
                onClick={() => onTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
        <div className="apps-header-actions">
          {tab === "apps" && (
            <button
              type="button"
              aria-pressed={connectedOnly}
              onClick={() => setConnectedOnly(!connectedOnly)}
            >
              Connected <span aria-hidden="true">›</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Reset app filters"
            title="Reset filters"
            onClick={() => {
              setQuery("");
              setCategory("All");
              setConnectedOnly(false);
            }}
          >
            ↻
          </button>
          <button
            type="button"
            aria-label="Close marketplace"
            onClick={onClose}
          >
            ×
          </button>
        </div>
      </header>
      <p className="apps-intro">
        {tab === "apps"
          ? "Connect an app or your own MCP server once. Agents on Claude (your account) can then use it, with your OK for each action."
          : tab === "agents"
            ? "Ready-made agents. Add one and start chatting right away."
            : agents.length
              ? "Instructions that teach an agent a task or a tool. Install one on any of your agents."
              : "Instructions that teach an agent a task or a tool. Create an agent first to install them."}
      </p>
      <div className="apps-search-row">
        <label className="apps-search-wrap">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m16 16 5 5" />
          </svg>
          <input
            className="apps-search"
            type="search"
            aria-label={
              tab === "apps"
                ? "Search apps"
                : tab === "agents"
                  ? "Search ready-made agents"
                  : "Search skills"
            }
            placeholder={tab === "skills" ? "Search" : `Search ${tab}`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {tab === "apps" && (
          <button
            className="apps-mcp"
            type="button"
            onClick={() => setShowMcp(true)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="3" y="4" width="18" height="6" rx="2" />
              <rect x="3" y="14" width="18" height="6" rx="2" />
              <path d="M7 7h.01M7 17h.01" />
            </svg>
            MCP servers
          </button>
        )}
      </div>
      {tab === "agents" && (
        <>
          <div
            className="apps-categories"
            role="group"
            aria-label="Agent categories"
          >
            {["All", ...CATALOG.map((c) => c.label)].map((label) => (
              <button
                key={label}
                type="button"
                aria-pressed={agentCategory === label}
                className={agentCategory === label ? "is-active" : ""}
                onClick={() => setAgentCategory(label)}
              >
                {label}
              </button>
            ))}
          </div>
          {CATALOG.filter(
            (c) => agentCategory === "All" || agentCategory === c.label,
          ).map((section) => {
            const q = query.trim().toLowerCase();
            const list = section.agents.filter((a) =>
              `${a.name} ${a.title} ${a.blurb}`.toLowerCase().includes(q),
            );
            // an agent you already added from here shows as Added
            const has = (a: { name: string; title: string }) =>
              agents.some((x) => x.name === a.name && x.title === a.title);
            const missing = section.agents.filter((a) => !has(a)).length;
            if (!list.length) return null;
            return (
              <section
                key={section.id}
                className="apps-group"
                aria-label={section.label}
              >
                <div className="apps-group-head">
                  <h2>{section.label}</h2>
                  {section.team && onAddTeam && !q && (
                    <button
                      type="button"
                      className="app-connect team-add"
                      disabled={adding !== null}
                      onClick={async () => {
                        setAdding(section.id);
                        try {
                          await onAddTeam(section.team!, section.agents);
                        } finally {
                          setAdding(null);
                        }
                      }}
                    >
                      {adding === section.id ? (
                        <Spinner />
                      ) : missing ? (
                        `Add whole team (${missing})`
                      ) : (
                        "Open team chat"
                      )}
                    </button>
                  )}
                </div>
                <ul className="apps-grid agent-grid">
                  {list.map((a) => (
                    <li
                      className="agent-card"
                      key={`${section.id}-${a.name}`}
                      style={{ "--agent": a.color } as CSSProperties}
                    >
                      <span className="agent-card-face" aria-hidden="true">
                        <AgentIcon color={a.color} shape={a.shape} />
                      </span>
                      <div className="agent-card-copy">
                        <h3>{a.name}</h3>
                        <span className="agent-card-role">{a.title}</span>
                        <p title={a.blurb}>{a.blurb}</p>
                      </div>
                      <button
                        className="app-connect"
                        type="button"
                        aria-label={
                          has(a) ? `${a.name} added` : `Add ${a.name}`
                        }
                        disabled={adding !== null || has(a)}
                        onClick={async () => {
                          setAdding(a.name);
                          try {
                            await onAddAgent({
                              name: a.name,
                              title: a.title,
                              purpose: a.purpose,
                              color: a.color,
                              shape: a.shape,
                            });
                          } finally {
                            setAdding(null);
                          }
                        }}
                      >
                        {adding === a.name ? (
                          <Spinner />
                        ) : has(a) ? (
                          "Added"
                        ) : (
                          "Add"
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {agentsShown === 0 && (
            <p className="apps-empty" role="status">
              No agents found. Try another name.
            </p>
          )}
        </>
      )}
      {tab === "skills" && (
        <SkillsList query={query} agents={agents} onToggle={onToggleSkill} />
      )}
      {tab === "apps" && showMcp && (
        <McpServersPanel onBack={() => setShowMcp(false)} />
      )}
      {tab === "apps" && !showMcp && (
        <>
          <div
            className="apps-categories"
            role="group"
            aria-label="App categories"
          >
            {categories.slice(0, 5).map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={category === name}
                onClick={() => {
                  setCategory(name);
                  setConnectedOnly(false);
                }}
              >
                {name}
              </button>
            ))}
            <select
              aria-label="More app categories"
              value={categories.slice(5).includes(category) ? category : ""}
              onChange={(event) => {
                setCategory(event.target.value || "All");
                setConnectedOnly(false);
              }}
            >
              <option value="">More</option>
              {categories.slice(5).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
          {groups.map((group) => {
            const items = shown.filter((app) => app[1] === group);
            return (
              <section className="apps-group" key={group} aria-label={group}>
                <header>
                  <h2>{group}</h2>
                  {category === "All" && (
                    <button type="button" onClick={() => setCategory(group)}>
                      View all
                    </button>
                  )}
                </header>
                <ul className="apps-grid">
                  {(category === "All" && !query.trim()
                    ? items.slice(0, 4)
                    : items
                  ).map(([name, , description]) => (
                    <li className="app-card" key={name}>
                      <span className="app-monogram" aria-hidden="true">
                        <img src={appLogos[name]} alt="" loading="lazy" />
                      </span>
                      <div className="app-card-copy">
                        <h3>{name}</h3>
                        <p title={description}>{description}</p>
                      </div>
                      {connected[name] ? (
                        <div className="app-connected">
                          <span title={connected[name].email}>
                            ✓ {connected[name].email || "Connected"}
                          </span>
                          <button
                            className="app-connect"
                            type="button"
                            aria-label={`Disconnect ${name}`}
                            onClick={() => void disconnect(name)}
                          >
                            Disconnect
                          </button>
                        </div>
                      ) : connecting === name ? (
                        <div className="app-connected">
                          <span>Finish in your browser…</span>
                          <button
                            className="app-connect"
                            type="button"
                            onClick={() => void api().apps.cancelConnect()}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          className="app-connect"
                          type="button"
                          aria-label={`Connect ${name}`}
                          disabled={connecting !== null}
                          onClick={() => void connect(name)}
                        >
                          Connect
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {shown.length === 0 && !status && <Loading />}
          {shown.length === 0 && status && (
            <p className="apps-empty" role="status">
              {connectedOnly
                ? "No apps connected yet."
                : "No apps found. Try another name or category."}
            </p>
          )}
        </>
      )}
      <dialog
        className="apps-connection-dialog"
        ref={dialog}
        aria-labelledby="app-connection-title"
      >
        <h2 id="app-connection-title">Connect an app</h2>
        <p>{notice}</p>
        <form method="dialog">
          <button>Got it</button>
        </form>
      </dialog>
    </section>
  );
}
