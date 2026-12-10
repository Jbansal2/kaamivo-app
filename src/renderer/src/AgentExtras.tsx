import { useEffect, useState } from "react";
import type { Agent, AgentChange, NewAgent } from "@shared/agents";
import { skillById } from "@shared/skills";
import type {
  Automation,
  AutomationSchedule,
  McpServer,
  UsageCounts,
} from "@shared/types";
import { api } from "./api";
import { Loading } from "./Login";
import { ago } from "./ago";
import { modelName } from "./modelName";

/** "Every weekday at 08:00", "Every day at 21:30", "Every 2 h" */
export function scheduleText(s: AutomationSchedule) {
  if (s.kind === "interval")
    return s.minutes % 60 === 0
      ? `Every ${s.minutes / 60} h`
      : `Every ${s.minutes} min`;
  return `${s.kind === "weekdays" ? "Every weekday" : "Every day"} at ${s.time}`;
}

const FIELD_LABELS: Record<string, string> = {
  name: "Name",
  title: "Label",
  purpose: "Instructions",
  model: "Model",
  thinking: "Reasoning",
  skills: "Skills",
  computer: "Works on",
  computerStyle: "Computer style",
  approval: "Before it acts",
  backup: "Backup AI",
  folder: "Working folder",
  appsOff: "Apps it can use",
  face: "Face",
  notify: "Alerts",
};

/** A change, said plainly: "Works on: Off → This computer". */
function changeText(c: AgentChange) {
  // what an unset value means for each setting
  const EMPTY: Record<string, string> = {
    computer: "Off",
    approval: "Ask first",
    notify: "Off",
    thinking: "Auto",
    model: "Default",
    backup: "None",
    folder: "Its own folder",
    face: "None",
    skills: "None",
    title: "None",
    computerStyle: "Careful",
  };
  const show = (v: unknown): string => {
    if (v === undefined || v === "" || (Array.isArray(v) && !v.length))
      return EMPTY[c.field] ?? "None";
    if (c.field === "computer") return v ? "This computer" : "Off";
    if (c.field === "approval")
      return v === "full" ? "Full access" : "Ask first";
    if (c.field === "notify") return v ? "On" : "Off";
    if (c.field === "computerStyle") return v === "fast" ? "Fast" : "Careful";
    if (typeof v === "object" && v && "model" in v)
      return modelName(String((v as { model: string }).model));
    if (c.field === "skills" && Array.isArray(v))
      return `${v.length} ${v.length === 1 ? "skill" : "skills"}`;
    if (Array.isArray(v)) return `${v.length} off`;
    const text = v === "xhigh" ? "X-High" : String(v);
    const nice =
      c.field === "thinking" || c.field === "face"
        ? text.charAt(0).toUpperCase() + text.slice(1)
        : text;
    return nice.length > 40 ? `${nice.slice(0, 40)}…` : nice;
  };
  if (c.field === "purpose") return "Instructions changed";
  return `${FIELD_LABELS[c.field] ?? c.field}: ${show(c.before)} → ${show(c.after)}`;
}

type OverviewData = {
  routines: Automation[];
  usage: UsageCounts | null;
  apps: string[];
  servers: McpServer[];
  allowed: number;
  learned: string[];
  history: AgentChange[];
  prompt: string;
};

/**
 * Overview, like OpenMausBot's: what the agent does, what it can reach,
 * what it won't do, its usage, its prompt and recent changes (with Undo).
 */
export function OverviewPanel({
  agent,
  onAgent,
}: {
  agent: Agent;
  onAgent: (next: Agent) => void;
}) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    const k = api();
    void Promise.all([
      k.automations.list().catch(() => ({ items: [], keepAwake: false })),
      k.usage.summary().catch(() => null),
      k.apps.status().catch(() => null),
      k.mcp.list().catch(() => [] as McpServer[]),
      k.chat.alwaysAllowed(agent.id).catch(() => []),
      k.memory.list(agent.id).catch(() => []),
      k.agents.history(agent.id).catch(() => [] as AgentChange[]),
      k.agents.prompt(agent.id).catch(() => ""),
    ]).then(
      ([autos, usage, apps, servers, allowed, memory, history, prompt]) => {
        if (!live) return;
        setData({
          routines: autos.items.filter((a) => a.agentId === agent.id),
          usage: usage?.agents.find((a) => a.id === agent.id) ?? null,
          apps: Object.keys(apps?.connected ?? {}),
          servers: servers.filter((s) => s.enabled),
          allowed: allowed.length,
          learned: memory
            .map((m) => /^Task "([^"]+)"/.exec(m.text)?.[1])
            .filter((t): t is string => !!t),
          history,
          prompt,
        });
      },
    );
    return () => {
      live = false;
    };
  }, [agent]);

  if (!data) return <Loading />;

  const off = new Set((agent.appsOff ?? []).map((n) => n.toLowerCase()));
  // Figma can be both a connected app and an MCP server: list it once
  const seen = new Set<string>();
  const apps = [...data.apps, ...data.servers.map((s) => s.name)].filter(
    (n) => {
      const key = n.toLowerCase();
      if (off.has(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    },
  );
  const does = [
    ...(agent.skills ?? []).map(
      (s) => `Knows how to ${(skillById(s)?.name ?? s).toLowerCase()}.`,
    ),
    ...data.learned.map((t) => `Learned the task "${t}".`),
    ...data.routines.map(
      (r) =>
        `${scheduleText(r.schedule)}: ${r.name}.${r.enabled ? "" : " (paused)"}`,
    ),
  ];
  const reach = [
    agent.computer ? "Works on: this computer." : "Can't use a computer.",
    agent.folder
      ? `Works in ${agent.folder}.`
      : "Works in its own private folder.",
    apps.length
      ? `Can use ${apps.length} connected ${apps.length === 1 ? "app" : "apps"}: ${apps.join(", ")}.`
      : "Has no connected apps.",
    ...(data.allowed
      ? [
          `${data.allowed} ${data.allowed === 1 ? "step is" : "steps are"} allowed without asking.`,
        ]
      : []),
  ];
  const wont = [
    ...(agent.approval === "full"
      ? ["Acts without asking, except deleting, installing and passwords."]
      : ["Asks before every action on your computer and apps."]),
    ...(data.routines.some((r) => r.enabled)
      ? []
      : ["Won't act on a schedule."]),
    ...(agent.computer ? [] : ["Won't use your mouse, keyboard or screen."]),
    ...(agent.folder
      ? []
      : ["Won't change files outside its own folder without asking."]),
  ];
  const bytes = new TextEncoder().encode(data.prompt).length;
  const u = data.usage;

  const undo = async (change: AgentChange) => {
    setError("");
    try {
      const next = await api().agents.undo(agent.id, change.id);
      onAgent(next);
    } catch {
      setError("Couldn't undo that change.");
    }
  };

  return (
    <div className="ap-overview">
      <OverviewList
        title="Does"
        lines={does}
        empty="Nothing scheduled or learned yet."
      />
      <OverviewList title="Can reach" lines={reach} />
      <OverviewList title="Won't" lines={wont} />

      <h2 className="ap-heading">Usage</h2>
      <div className="ap-usage">
        {(
          [
            ["Messages", u?.messages ?? 0],
            ["Replies", u?.replies ?? 0],
            ["Tokens", (u?.inputTokens ?? 0) + (u?.outputTokens ?? 0)],
          ] as const
        ).map(([label, n]) => (
          <div key={label}>
            <strong>{n.toLocaleString()}</strong>
            <small>{label}</small>
          </div>
        ))}
      </div>
      {!u && <p className="ap-note">No usage recorded yet for this agent.</p>}

      <details className="ap-prompt">
        <summary>
          Prompt preview · {bytes.toLocaleString()} bytes ≈{" "}
          {Math.ceil(bytes / 4).toLocaleString()} tokens
        </summary>
        <pre>{data.prompt || "Couldn't load the prompt preview."}</pre>
      </details>

      <h2 className="ap-heading">Recent changes</h2>
      {error && (
        <p className="login-error ap-error" role="alert">
          {error}
        </p>
      )}
      {data.history.length ? (
        <ul className="ap-changes">
          {data.history.slice(0, 8).map((c) => (
            <li key={c.id}>
              <span>
                {changeText(c)}
                <small>{ago(c.at)}</small>
              </span>
              <button
                type="button"
                className="link-btn"
                aria-label={`Undo: ${changeText(c)}`}
                onClick={() => void undo(c)}
              >
                Undo
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="ap-note">Nothing changed recently.</p>
      )}
    </div>
  );
}

function OverviewList({
  title,
  lines,
  empty,
}: {
  title: string;
  lines: string[];
  empty?: string;
}) {
  return (
    <section className="ap-ov-block" aria-label={title}>
      <h2 className="ap-heading">{title}</h2>
      {lines.length ? (
        <ul>
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : (
        <p className="ap-note">{empty}</p>
      )}
    </section>
  );
}

/** Routines: the jobs this agent runs on a schedule. */
export function RoutinesPanel({
  agent,
  onOpen,
}: {
  agent: Agent;
  /** null = a new routine */
  onOpen: (id: string | null) => void;
}) {
  const [items, setItems] = useState<Automation[] | null>(null);
  useEffect(() => {
    let live = true;
    void api()
      .automations.list()
      .then((s) => live && setItems(s.items))
      .catch(() => live && setItems([]));
    return () => {
      live = false;
    };
  }, [agent.id]);
  if (!items) return <Loading />;
  const mine = items.filter((a) => a.agentId === agent.id);
  return (
    <div className="ap-routines">
      <div className="ap-skills-head">
        <h2 className="ap-heading">Routines</h2>
        <button type="button" className="link-btn" onClick={() => onOpen(null)}>
          Add a routine
        </button>
      </div>
      {mine.length ? (
        <ul className="ap-routine-list">
          {mine.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className="ap-routine"
                onClick={() => onOpen(r.id)}
              >
                <strong>{r.name}</strong>
                <small>
                  {scheduleText(r.schedule)}
                  {r.enabled
                    ? r.nextRunAt
                      ? ` · next ${new Date(r.nextRunAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}`
                      : ""
                    : " · paused"}
                </small>
              </button>
              <input
                type="checkbox"
                role="switch"
                aria-label={`Run ${r.name}`}
                checked={r.enabled}
                onChange={async (e) => {
                  const next = await api().automations.update(r.id, {
                    enabled: e.target.checked,
                  });
                  setItems(next.items);
                }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="ap-note">
          Jobs {agent.name} runs on a schedule, like a news roundup every
          morning.
        </p>
      )}
      <p className="ap-note">
        Or just ask {agent.name} in chat: “every weekday at 8, send me a
        summary”.
      </p>
    </div>
  );
}

/** Access → Working folder: its private folder, or one the user picks. */
export function FolderAccess({
  agent,
  save,
}: {
  agent: Agent;
  save: (patch: Partial<NewAgent>) => Promise<boolean>;
}) {
  const own = !agent.folder;
  const choose = async () => {
    const folder = await api().files.pickFolder();
    if (folder) await save({ folder });
  };
  return (
    <section className="ap-access-block" aria-label="Working folder">
      <div className="ap-works">
        <strong>Working folder</strong>
        <small>Where {agent.name} saves and changes files.</small>
      </div>
      <div className="ap-dest" role="group" aria-label="Working folder">
        <button
          type="button"
          aria-pressed={own}
          className={`ap-dest-card${own ? " is-on" : ""}`}
          onClick={() => void save({ folder: "" })}
        >
          <span className="ap-dest-label">Its own private folder</span>
          <small>Nothing else on this computer is touched</small>
        </button>
        <button
          type="button"
          aria-pressed={!own}
          className={`ap-dest-card${own ? "" : " is-on"}`}
          onClick={() => void choose()}
        >
          <span className="ap-dest-label">A folder you choose</span>
          <small>Desktop, a project, Downloads</small>
        </button>
      </div>
      {agent.folder && (
        <p className="ap-folder">
          <span title={agent.folder}>{agent.folder}</span>
          <button
            type="button"
            className="link-btn"
            onClick={() => void choose()}
          >
            Change
          </button>
        </p>
      )}
      {agent.folder && (
        <p className="ap-note">
          {agent.name} can save files in this folder without asking. Deleting
          still asks.
        </p>
      )}
    </section>
  );
}
