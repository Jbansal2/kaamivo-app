import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { shellRisky } from "./workspace";

/**
 * "Always allow" choices, per agent, like OpenMausBot: once the user says
 * "always" for a kind of step, that agent stops asking for it. Risky steps
 * (deleting, installing, starting programs) and typing saved passwords
 * never get a rule, so they always ask.
 */
export type AlwaysRule = { key: string; label: string };

/** The rule a step falls under, or null if it must always ask. */
export function ruleFor(
  tool: string,
  input: Record<string, unknown>,
  workspace?: string,
): AlwaysRule | null {
  const short = tool.replace(/^mcp__kaamivo__/, "");
  if (/^computer_/.test(short))
    return {
      key: "computer",
      label: "Always allow mouse, keyboard and screen",
    };
  if (short === "vault_type" || short === "vault_list") return null;
  if (short === "apps_run") {
    const t = typeof input.tool === "string" ? input.tool.trim() : "";
    return t
      ? { key: `app:${t.toUpperCase()}`, label: `Always allow ${t}` }
      : null;
  }
  if (tool === "Bash" || tool === "PowerShell") {
    const cmd = typeof input.command === "string" ? input.command.trim() : "";
    if (!cmd || shellRisky(cmd, workspace)) return null;
    const names = programs(cmd);
    if (!names) return null;
    return {
      key: `shell:${names.join("+")}`,
      label: `Always allow ${names.map((n) => `"${n}"`).join(" + ")} commands`,
    };
  }
  const files: Record<string, string> = {
    Read: "Always allow reading files",
    Glob: "Always allow reading files",
    Grep: "Always allow reading files",
    Write: "Always allow saving files",
    Edit: "Always allow saving files",
    MultiEdit: "Always allow saving files",
    NotebookEdit: "Always allow saving files",
    WebFetch: "Always allow opening web pages",
    WebSearch: "Always allow web search",
  };
  if (files[tool]) {
    const kind = files[tool].replace(/^Always allow /, "");
    return { key: `tool:${kind}`, label: files[tool] };
  }
  // one "Always allow" covers all of an MCP server's tools (Figma has 50+)
  const mcp = /^mcp__(.+?)__(.+)$/.exec(tool);
  if (mcp && mcp[1] !== "kaamivo")
    return {
      key: `mcp:${mcp[1]}`,
      label: `Always allow ${serverLabel(mcp[1])}`,
    };
  return null;
}

const serverLabel = (name: string) =>
  name.toLowerCase() === "figma" ? "Figma" : `everything from ${name}`;

/** just moving into a folder: never what a rule should be about */
const MOVES = new Set(["cd", "set-location", "sl", "chdir", "pushd", "popd"]);

/**
 * The programs a command line runs, e.g. ["python"] for
 * `cd C:/work && python make.py`, or null when it can't be told safely.
 */
export function programs(cmd: string): string[] | null {
  const found = new Set<string>();
  for (const part of cmd.split(/&&|\|\||;|\||\n/)) {
    const word = /^[&.\s(]*["']?([^\s"'()]+)/.exec(part)?.[1] ?? "";
    if (!word) continue;
    const name = word
      .split(/[\\/]/)
      .pop()!
      .replace(/\.exe$/i, "")
      .toLowerCase();
    if (!/^[a-z0-9._-]+$/.test(name)) return null;
    if (!MOVES.has(name)) found.add(name);
  }
  return found.size ? [...found].sort() : null;
}

/** rules saved by older versions, in today's form (or dropped) */
function upgrade(rules: AlwaysRule[]): AlwaysRule[] {
  const out: AlwaysRule[] = [];
  for (const r of rules) {
    let rule: AlwaysRule | null = r;
    const old = /^mcp:mcp__(.+?)__/.exec(r.key);
    if (old)
      rule = {
        key: `mcp:${old[1]}`,
        label: `Always allow ${serverLabel(old[1])}`,
      };
    // "cd" let any command after "cd folder &&" run without asking
    if (MOVES.has(r.key.replace(/^shell:/, ""))) rule = null;
    if (rule && !out.some((x) => x.key === rule.key)) out.push(rule);
  }
  return out;
}

export type ApprovalRules = ReturnType<typeof createApprovalRules>;

export function createApprovalRules(file: string) {
  const data: Record<string, AlwaysRule[]> = {};
  try {
    const raw = JSON.parse(readFileSync(file, "utf8"));
    if (raw && typeof raw === "object")
      for (const [agent, rules] of Object.entries(raw))
        if (Array.isArray(rules)) {
          const list = upgrade(rules as AlwaysRule[]);
          if (list.length) data[agent] = list;
        }
  } catch {
    // no rules yet
  }
  const save = () => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(data, null, 1), "utf8");
  };
  return {
    has: (agent: string, key: string) =>
      !!data[agent]?.some((r) => r.key === key),
    add(agent: string, rule: AlwaysRule) {
      const list = data[agent] ?? [];
      if (!list.some((r) => r.key === rule.key)) list.push(rule);
      data[agent] = list;
      save();
    },
    list: (agent: string): AlwaysRule[] => [...(data[agent] ?? [])],
    remove(agent: string, key?: string) {
      data[agent] = key ? (data[agent] ?? []).filter((r) => r.key !== key) : [];
      if (!data[agent].length) delete data[agent];
      save();
    },
  };
}

export const rulesFile = (dataDir: string) =>
  join(dataDir, "approval-rules.json");
