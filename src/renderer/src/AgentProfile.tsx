import { api } from "./api";
import { useEffect, useId, useState, type CSSProperties } from "react";
import {
  AGENT_COLORS,
  AGENT_FACES,
  AGENT_SHAPES,
  THINKING_LEVELS,
  NAME_MAX,
  PURPOSE_MAX,
  TITLE_MAX,
  type Agent,
  type NewAgent,
} from "@shared/agents";
import { providerById, providers, type ModelChoice } from "@shared/models";
import { skillById } from "@shared/skills";
import type { ChatMessage, KeyStatus, Settings } from "@shared/types";
import AgentIcon from "./bots/AgentIcon";
import MemoryPanel from "./MemoryPanel";
import { ago } from "./ago";
import { modelName } from "./modelName";
import { FolderAccess, OverviewPanel, RoutinesPanel } from "./AgentExtras";

const THINKING_LABELS: Record<string, string> = {
  auto: "Auto",
  low: "Low",
  medium: "Medium",
  high: "High",
  xhigh: "X-High",
  max: "Max",
};
const FACE_LABELS: Record<string, string> = {
  happy: "Happy",
  wink: "Wink",
  surprised: "Curious",
  thinking: "Thinking",
  love: "Love",
  sleepy: "Sleepy",
};
type Tab =
  "overview" | "details" | "access" | "library" | "routines" | "memory";

const encode = (m?: ModelChoice) => (m ? `${m.provider}:${m.model}` : "");
const decode = (value: string): ModelChoice | undefined => {
  const at = value.indexOf(":");
  const provider = at > 0 ? providerById(value.slice(0, at)) : undefined;
  return provider
    ? { provider: provider.id, model: value.slice(at + 1) }
    : undefined;
};

const oneLine = (text: string) =>
  text
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** The agent's profile, shown on the right of its chat. */
/** the tab last open, so coming back from a routine lands where you were */
let lastTab: { agent: string; tab: Tab } = { agent: "", tab: "overview" };

export default function AgentProfile({
  agent,
  settings,
  keys,
  messages,
  onUpdate,
  onClose,
  onClear,
  onDelete,
  onBrowseSkills,
  onRoutine,
  onAgent,
}: {
  agent: Agent;
  settings: Settings;
  keys: KeyStatus;
  messages: ChatMessage[];
  onUpdate: (patch: Partial<NewAgent>) => Promise<void>;
  onClose: () => void;
  onClear: () => void;
  onDelete: () => void;
  onBrowseSkills: () => void;
  /** open a routine of this agent (null = a new one) */
  onRoutine: (id: string | null) => void;
  /** the agent changed outside onUpdate (an Undo) */
  onAgent: (next: Agent) => void;
}) {
  const id = useId();
  const [name, setName] = useState(agent.name);
  const [title, setTitle] = useState(agent.title);
  const [purpose, setPurpose] = useState(agent.purpose);
  const [lookOpen, setLookOpen] = useState(false);
  const [tab, setTabState] = useState<Tab>(() =>
    lastTab.agent === agent.id ? lastTab.tab : "overview",
  );
  const setTab = (next: Tab) => {
    lastTab = { agent: agent.id, tab: next };
    setTabState(next);
  };
  const [confirm, setConfirm] = useState<"clear" | "delete" | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  // keep each field in step with its own saved value, so saving one field
  // never wipes what you're typing in another
  useEffect(() => setName(agent.name), [agent.name]);
  useEffect(() => setTitle(agent.title), [agent.title]);
  useEffect(() => setPurpose(agent.purpose), [agent.purpose]);
  // another agent picked: start fresh with its values
  useEffect(() => {
    setName(agent.name);
    setTitle(agent.title);
    setPurpose(agent.purpose);
    setConfirm(null);
    setError("");
    setSaved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent.id]);

  const save = async (patch: Partial<NewAgent>) => {
    setError("");
    try {
      await onUpdate(patch);
      return true;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message.replace(
              /^Error invoking remote method '[^']+': (Error: )?/,
              "",
            )
          : "Couldn't save that.",
      );
      return false;
    }
  };

  const saveName = () => {
    const clean = name.trim();
    if (!clean) return setName(agent.name);
    if (clean !== agent.name) void save({ name: clean });
  };
  const saveTitle = () => {
    if (title.trim() !== agent.title) void save({ title: title.trim() });
  };

  const first = messages.find((m) => m.role === "user");
  const last = messages[messages.length - 1];

  return (
    <aside
      className="agent-profile"
      aria-label={`${agent.name} profile`}
      style={{ "--agent": agent.color } as CSSProperties}
    >
      <div className="ap-top">
        <button
          type="button"
          className="ap-icon-btn"
          aria-label="Close profile"
          title="Close"
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <button
        type="button"
        className="ap-avatar"
        aria-label="Change colour and shape"
        aria-expanded={lookOpen}
        title="Change colour and shape"
        onClick={() => setLookOpen((v) => !v)}
      >
        <AgentIcon
          color={agent.color}
          shape={agent.shape}
          active
          face={agent.face}
        />
      </button>

      {lookOpen && (
        <div className="ap-look">
          <div className="swatches" role="radiogroup" aria-label="Colour">
            {AGENT_COLORS.map((c, i) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={agent.color === c}
                aria-label={`Colour ${i + 1}`}
                className={`swatch${agent.color === c ? " is-on" : ""}`}
                style={{ "--swatch": c } as CSSProperties}
                onClick={() => void save({ color: c })}
              />
            ))}
          </div>
          <div className="ap-faces" role="radiogroup" aria-label="Face">
            {[undefined, ...AGENT_FACES].map((f) => (
              <button
                key={f ?? "usual"}
                type="button"
                role="radio"
                aria-checked={agent.face === f}
                aria-label={f ? FACE_LABELS[f] : "Usual"}
                title={f ? FACE_LABELS[f] : "Usual expressions"}
                className={`shape-pick${agent.face === f ? " is-on" : ""}`}
                onClick={() => void save({ face: f })}
              >
                <AgentIcon
                  color={agent.color}
                  shape={agent.shape}
                  mood={f ?? "neutral"}
                />
              </button>
            ))}
          </div>
          <div className="shapes" role="radiogroup" aria-label="Shape">
            {AGENT_SHAPES.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={agent.shape === s}
                aria-label={s}
                className={`shape-pick${agent.shape === s ? " is-on" : ""}`}
                onClick={() => void save({ shape: s })}
              >
                <AgentIcon color={agent.color} shape={s} />
              </button>
            ))}
          </div>
        </div>
      )}

      <label className="sr-only" htmlFor={`${id}-name`}>
        Agent name
      </label>
      <input
        id={`${id}-name`}
        className="ap-name"
        value={name}
        maxLength={NAME_MAX}
        onChange={(e) => setName(e.target.value)}
        onBlur={saveName}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <label className="sr-only" htmlFor={`${id}-title`}>
        Label
      </label>
      <input
        id={`${id}-title`}
        className="ap-label"
        value={title}
        maxLength={TITLE_MAX}
        placeholder="Add a label"
        onChange={(e) => setTitle(e.target.value)}
        onBlur={saveTitle}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      {error && (
        <p className="login-error ap-error" role="alert">
          {error}
        </p>
      )}

      <div className="ap-tabs" role="tablist" aria-label="Agent panel">
        {(
          [
            ["overview", "Overview"],
            ["details", "Details"],
            ["access", "Access"],
            ["library", "Skills"],
            ["routines", "Routines"],
            ["memory", "Memory"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            className={tab === value ? "is-on" : ""}
            onClick={() => setTab(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "details" && (
        <>
          <h2 className="ap-heading">Conversation</h2>
          <div className="ap-card ap-convo">
            {last ? (
              <>
                <div className="ap-convo-top">
                  <strong>{oneLine(first?.text ?? last.text)}</strong>
                  <small>{ago(last.at)}</small>
                </div>
                <span>{oneLine(last.text)}</span>
              </>
            ) : (
              <span>No messages yet.</span>
            )}
          </div>

          <div className="ap-card ap-settings">
            <label className="ap-row" htmlFor={`${id}-model`}>
              <span className="ap-row-label">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3l1.8 4.6L18 9.4l-4.2 1.8L12 16l-1.8-4.8L6 9.4l4.2-1.8ZM18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z" />
                </svg>
                Model
              </span>
              <select
                id={`${id}-model`}
                value={encode(agent.model)}
                onChange={(e) => void save({ model: decode(e.target.value) })}
              >
                <option value="">
                  Default · {modelName(settings.defaultModel.model)}
                </option>
                {providers.map((p) => (
                  <optgroup
                    key={p.id}
                    label={`${p.name}${keys[p.id] ? "" : " (no key yet)"}`}
                  >
                    {p.models.map((m) => (
                      <option
                        key={m}
                        value={encode({ provider: p.id, model: m })}
                      >
                        {modelName(m)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>

            <label className="ap-row" htmlFor={`${id}-thinking`}>
              <span className="ap-row-label">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z" />
                </svg>
                Reasoning
              </span>
              <select
                id={`${id}-thinking`}
                value={agent.thinking ?? "auto"}
                onChange={(e) =>
                  void save({
                    thinking: e.target.value as NonNullable<Agent["thinking"]>,
                  })
                }
              >
                {THINKING_LEVELS.map((t) => (
                  <option key={t} value={t}>
                    {THINKING_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>

            <label className="ap-row" htmlFor={`${id}-approval`}>
              <span className="ap-row-label">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3 19 6v6c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6Z" />
                </svg>
                Before {agent.name} acts
              </span>
              <select
                id={`${id}-approval`}
                value={agent.approval ?? "ask"}
                onChange={(e) =>
                  void save({
                    approval: e.target.value === "full" ? "full" : "ask",
                  })
                }
              >
                <option value="ask">Ask first</option>
                <option value="full">Full access</option>
              </select>
            </label>
            {agent.approval === "full" && (
              <p className="ap-note ap-row-note">
                Deleting, installing and passwords still ask.
              </p>
            )}

            <label className="ap-row" htmlFor={`${id}-backup`}>
              <span className="ap-row-label">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" />
                </svg>
                Backup AI
              </span>
              <select
                id={`${id}-backup`}
                value={encode(agent.backup)}
                onChange={(e) => void save({ backup: decode(e.target.value) })}
              >
                <option value="">None</option>
                {/* only AIs that are set up can stand in */}
                {providers
                  .filter((p) => keys[p.id] || agent.backup?.provider === p.id)
                  .map((p) => (
                    <optgroup key={p.id} label={p.name}>
                      {p.models.map((m) => (
                        <option
                          key={m}
                          value={encode({ provider: p.id, model: m })}
                        >
                          {modelName(m)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
              </select>
            </label>
            <p className="ap-note ap-row-note">
              Answers when {agent.name}'s AI is at its usage limit or can't
              start on a message.
            </p>

            <label className="ap-row ap-row-switch" htmlFor={`${id}-notify`}>
              <span className="ap-row-label">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15ZM10 20.5a2 2 0 0 0 4 0" />
                </svg>
                Alerts
              </span>
              <input
                id={`${id}-notify`}
                type="checkbox"
                role="switch"
                checked={!!agent.notify}
                onChange={(e) => void save({ notify: e.target.checked })}
              />
            </label>
            <p className="ap-note ap-row-note">
              Notify me when {agent.name} replies while Kaamivo is in the
              background.
            </p>

            <div className="ap-instructions">
              <label htmlFor={`${id}-purpose`}>Instructions</label>
              <textarea
                id={`${id}-purpose`}
                value={purpose}
                maxLength={PURPOSE_MAX}
                rows={5}
                placeholder={`How should ${agent.name} work? What should it always or never do?`}
                onChange={(e) => {
                  setPurpose(e.target.value);
                  setSaved(false);
                }}
              />
              <div className="ap-done-row">
                {saved && <span className="ap-saved">Saved</span>}
                <button
                  type="button"
                  className="ap-done"
                  disabled={purpose.trim() === agent.purpose.trim()}
                  onClick={async () => {
                    if (await save({ purpose: purpose.trim() })) setSaved(true);
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          </div>

          <h2 className="ap-heading">This conversation</h2>
          <div className="ap-actions">
            <button
              type="button"
              className="ap-action"
              disabled={messages.length === 0}
              onClick={() => setConfirm("clear")}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5M4 4v4.5h4.5" />
              </svg>
              Start fresh
            </button>
            <button
              type="button"
              className="ap-action"
              aria-disabled="true"
              title="Coming soon"
              onClick={(e) => e.preventDefault()}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m20 20-4.2-4.2" />
              </svg>
              Find in conversation
              <small>Soon</small>
            </button>
          </div>
          <div className="ap-danger">
            {confirm ? (
              <div className="ap-confirm">
                <span>
                  {confirm === "clear"
                    ? "Clear this chat?"
                    : `Delete ${agent.name} and its chat?`}
                </span>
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
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-ghost ap-delete"
                  onClick={() => setConfirm("delete")}
                >
                  Delete agent
                </button>
              </>
            )}
          </div>
        </>
      )}

      {tab === "library" && (
        <>
          <div className="ap-skills-head">
            <h2 className="ap-heading">Skills</h2>
            <button type="button" className="link-btn" onClick={onBrowseSkills}>
              Browse skills
            </button>
          </div>
          {agent.skills?.length ? (
            <ul className="ap-skills">
              {agent.skills.map((skillId) => {
                const skill = skillById(skillId);
                if (!skill) return null;
                return (
                  <li key={skillId}>
                    {skill.name}
                    <button
                      type="button"
                      aria-label={`Remove ${skill.name}`}
                      title="Remove"
                      onClick={() =>
                        void save({
                          skills: (agent.skills ?? []).filter(
                            (x) => x !== skillId,
                          ),
                        })
                      }
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="ap-skills-empty">No skills installed yet.</p>
          )}
        </>
      )}

      {tab === "memory" && <MemoryPanel agent={agent} />}

      {tab === "overview" && <OverviewPanel agent={agent} onAgent={onAgent} />}

      {tab === "routines" && <RoutinesPanel agent={agent} onOpen={onRoutine} />}

      {tab === "access" && (
        <div className="ap-computer">
          <div className="ap-works">
            <strong>Works on</strong>
            <small>Choose where {agent.name} works.</small>
          </div>
          <div
            className="ap-dest"
            role="group"
            aria-label="Computer destination"
          >
            {(
              [
                [true, "This computer", "Your files and apps", MONITOR],
                [false, "Off", "No computer access", POWER],
              ] as const
            ).map(([on, label, desc, icon]) => {
              const picked = !!agent.computer === on;
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={picked}
                  className={`ap-dest-card${picked ? " is-on" : ""}`}
                  onClick={() => void save({ computer: on })}
                >
                  <span className="ap-dest-label">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d={picked ? CHECK : icon} />
                    </svg>
                    {label}
                  </span>
                  <small>{desc}</small>
                </button>
              );
            })}
          </div>
          <FolderAccess agent={agent} save={save} />
          <AlwaysAllowed agentId={agent.id} name={agent.name} />
        </div>
      )}
    </aside>
  );
}

// small line icons for the "Works on" cards
const MONITOR = "M3 5h18v11H3zM8 20h8M12 16v4";
const POWER = "M12 3v9M6.3 6.3a8 8 0 1 0 11.4 0";
const CHECK = "M4 12.5 9.5 18 20 6.5";

/** The steps this agent may do without asking, with a way to take them back. */
function AlwaysAllowed({ agentId, name }: { agentId: string; name: string }) {
  const [rules, setRules] = useState<{ key: string; label: string }[]>([]);
  useEffect(() => {
    let live = true;
    void api()
      .chat.alwaysAllowed(agentId)
      .then((r) => live && setRules(r ?? []));
    return () => {
      live = false;
    };
  }, [agentId]);
  if (!rules.length) return null;
  const forget = async (key?: string) => {
    await api().chat.forgetAllowed(agentId, key);
    setRules((r) => (key ? r.filter((x) => x.key !== key) : []));
  };
  return (
    <section className="ap-always" aria-label={`${name} can do without asking`}>
      <div className="ap-always-head">
        <strong>Allowed without asking</strong>
        <button type="button" onClick={() => void forget()}>
          Reset all
        </button>
      </div>
      <ul>
        {rules.map((r) => (
          <li key={r.key}>
            <span>{r.label.replace(/^Always allow /, "")}</span>
            <button
              type="button"
              aria-label={`Stop allowing: ${r.label.replace(/^Always allow /, "")}`}
              onClick={() => void forget(r.key)}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
