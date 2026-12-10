import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import {
  AGENT_FACES,
  type AgentChange,
  type AgentFace,
  THINKING_LEVELS,
  type ThinkingLevel,
  AGENT_COLORS,
  AGENT_SHAPES,
  NAME_MAX,
  TITLE_MAX,
  PURPOSE_MAX,
  slugify,
  type Agent,
  type AgentId,
  type AgentShape,
  type NewAgent,
} from "@shared/agents";
import { providerById, type ModelChoice } from "@shared/models";
import { skillById } from "@shared/skills";

export const MAX_AGENTS = 50;

const isColor = (c: unknown): c is string =>
  typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
const isShape = (s: unknown): s is AgentShape =>
  typeof s === "string" && (AGENT_SHAPES as readonly string[]).includes(s);

function cleanModel(raw: unknown): ModelChoice | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { provider, model } = raw as ModelChoice;
  if (!providerById(provider) || typeof model !== "string") return undefined;
  const clean = model.trim();
  return clean && clean.length < 120 ? { provider, model: clean } : undefined;
}

/** Validates the editable fields; throws a message a person can act on. */
function cleanInput(raw: Partial<NewAgent>, partial: boolean) {
  const out: Partial<NewAgent> = {};
  if (!partial || "name" in raw) {
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (!name) throw new Error("Give your agent a name.");
    if (name.length > NAME_MAX)
      throw new Error(`Keep the name under ${NAME_MAX} characters.`);
    out.name = name;
  }
  if (!partial || "title" in raw) {
    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    if (title.length > TITLE_MAX)
      throw new Error(`Keep the title under ${TITLE_MAX} characters.`);
    out.title = title;
  }
  if (!partial || "purpose" in raw) {
    const purpose = typeof raw.purpose === "string" ? raw.purpose.trim() : "";
    if (purpose.length > PURPOSE_MAX)
      throw new Error(`Keep this under ${PURPOSE_MAX} characters.`);
    out.purpose = purpose;
  }
  if (!partial || "color" in raw)
    out.color = isColor(raw.color) ? raw.color : AGENT_COLORS[6];
  if (!partial || "shape" in raw)
    out.shape = isShape(raw.shape) ? raw.shape : "square";
  if ("model" in raw) out.model = cleanModel(raw.model);
  if ("computer" in raw) out.computer = raw.computer === true;
  if ("computerStyle" in raw)
    out.computerStyle = raw.computerStyle === "fast" ? "fast" : "person";
  if ("thinking" in raw)
    out.thinking = (THINKING_LEVELS as readonly string[]).includes(
      raw.thinking as string,
    )
      ? (raw.thinking as ThinkingLevel)
      : "auto";
  if ("approval" in raw)
    out.approval = raw.approval === "full" ? "full" : "ask";
  if ("backup" in raw) out.backup = cleanModel(raw.backup);
  if ("folder" in raw) {
    const folder = typeof raw.folder === "string" ? raw.folder.trim() : "";
    if (folder) {
      let ok: boolean;
      try {
        ok = isAbsolute(folder) && statSync(folder).isDirectory();
      } catch {
        ok = false;
      }
      if (!ok) throw new Error("That folder doesn't exist.");
    }
    out.folder = folder || undefined;
  }
  if ("appsOff" in raw)
    out.appsOff = Array.isArray(raw.appsOff)
      ? [
          ...new Set(
            raw.appsOff.filter(
              (n): n is string => typeof n === "string" && n.length < 80,
            ),
          ),
        ].slice(0, 100)
      : [];
  if ("face" in raw)
    out.face = (AGENT_FACES as readonly string[]).includes(raw.face as string)
      ? (raw.face as AgentFace)
      : undefined;
  if ("notify" in raw) out.notify = raw.notify === true;
  if ("skills" in raw)
    out.skills = Array.isArray(raw.skills)
      ? [
          ...new Set(
            raw.skills.filter(
              (id) => typeof id === "string" && !!skillById(id),
            ),
          ),
        ]
      : [];
  return out;
}

/** The user's agents, saved as agents.json in the app's data folder. */
export function createAgentStore(dir: string, now = () => new Date()) {
  const file = join(dir, "agents.json");
  let agents: Agent[] = [];
  try {
    const raw = JSON.parse(readFileSync(file, "utf8"));
    if (Array.isArray(raw))
      agents = raw
        .filter(
          (a): a is Agent =>
            !!a && typeof a.id === "string" && typeof a.name === "string",
        )
        .map((a) => ({
          ...a,
          title: typeof a.title === "string" ? a.title : "",
        }));
  } catch {
    agents = [];
  }
  const save = () => {
    writeFileSync(`${file}.tmp`, JSON.stringify(agents, null, 2), "utf8");
    renameSync(`${file}.tmp`, file);
  };

  // the History list: each agent's recent setting changes, oldest first
  const changesFile = join(dir, "agent-changes.json");
  let changes: Record<AgentId, AgentChange[]> = {};
  try {
    const raw = JSON.parse(readFileSync(changesFile, "utf8"));
    if (raw && typeof raw === "object" && !Array.isArray(raw)) changes = raw;
  } catch {
    changes = {};
  }
  const saveChanges = () =>
    writeFileSync(changesFile, JSON.stringify(changes, null, 1), "utf8");
  function record(id: AgentId, before: Agent, after: Agent, fields: string[]) {
    const list = changes[id] ?? [];
    for (const field of TRACKED) {
      if (!fields.includes(field)) continue;
      const was = before[field as keyof Agent];
      const now_ = after[field as keyof Agent];
      if (JSON.stringify(was) === JSON.stringify(now_)) continue;
      list.push({
        id: randomUUID(),
        at: now().toISOString(),
        field,
        ...(was !== undefined ? { before: was } : {}),
        ...(now_ !== undefined ? { after: now_ } : {}),
      });
    }
    changes[id] = list.slice(-MAX_CHANGES);
    if (!changes[id].length) delete changes[id];
    saveChanges();
  }

  return {
    list: (): Agent[] => agents,
    get: (id: unknown): Agent | undefined =>
      typeof id === "string" ? agents.find((a) => a.id === id) : undefined,

    create(raw: Partial<NewAgent>): Agent {
      if (agents.length >= MAX_AGENTS)
        throw new Error(`You can have up to ${MAX_AGENTS} agents.`);
      const input = cleanInput(raw ?? {}, false) as NewAgent;
      // short readable ids, so agents can name each other in handoffs
      const base = slugify(input.name);
      let id = base;
      for (let n = 2; agents.some((a) => a.id === id); n++) id = `${base}-${n}`;
      const agent: Agent = {
        id,
        name: input.name,
        title: input.title,
        color: input.color,
        shape: input.shape,
        purpose: input.purpose,
        ...(input.model ? { model: input.model } : {}),
        ...(input.skills?.length ? { skills: input.skills } : {}),
        ...(input.computer ? { computer: true } : {}),
        ...(input.computerStyle === "fast"
          ? { computerStyle: "fast" as const }
          : {}),
        createdAt: now().toISOString(),
      };
      agents = [...agents, agent];
      save();
      return agent;
    },

    update(id: AgentId, raw: Partial<NewAgent>): Agent {
      const index = agents.findIndex((a) => a.id === id);
      if (index === -1) throw new Error("That agent no longer exists.");
      const patch = cleanInput(raw ?? {}, true);
      const before = agents[index];
      const next: Agent = { ...before, ...patch };
      // empty values are dropped, so the saved file stays tidy
      for (const key of OPTIONAL)
        if (key in patch && !hasValue(patch[key])) delete next[key];
      agents = agents.map((a, i) => (i === index ? next : a));
      save();
      record(id, before, next, Object.keys(patch) as (keyof NewAgent)[]);
      return next;
    },

    remove(id: AgentId) {
      agents = agents.filter((a) => a.id !== id);
      delete changes[id];
      save();
      saveChanges();
      return agents;
    },

    /** Recent changes to an agent's settings, newest first. */
    history: (id: AgentId): AgentChange[] => [...(changes[id] ?? [])].reverse(),

    /** Put one setting back the way it was before a change. */
    undo(id: AgentId, changeId: string): Agent {
      const change = changes[id]?.find((c) => c.id === changeId);
      if (!change) throw new Error("That change can't be undone any more.");
      return this.update(id, {
        [change.field]: change.before ?? EMPTY[change.field],
      } as Partial<NewAgent>);
    },
  };
}

/** Settings that are left out of agents.json when empty. */
const OPTIONAL = [
  "model",
  "computer",
  "backup",
  "folder",
  "appsOff",
  "face",
  "notify",
] as const satisfies readonly (keyof Agent)[];

/** What "not set" means for each field, when undoing back to it. */
const EMPTY: Partial<Record<keyof NewAgent, unknown>> = {
  title: "",
  purpose: "",
  computer: false,
  notify: false,
  appsOff: [],
  skills: [],
  folder: "",
  thinking: "auto",
  approval: "ask",
  computerStyle: "person",
};

const hasValue = (v: unknown) =>
  v !== undefined && v !== false && !(Array.isArray(v) && !v.length);

/** Changes worth keeping (and undoing); colour and shape aren't. */
const TRACKED: (keyof NewAgent)[] = [
  "name",
  "title",
  "purpose",
  "model",
  "thinking",
  "skills",
  "computer",
  "computerStyle",
  "approval",
  "backup",
  "folder",
  "appsOff",
  "face",
  "notify",
];
const MAX_CHANGES = 30;

export type AgentStore = ReturnType<typeof createAgentStore>;
