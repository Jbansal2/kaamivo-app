import { mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, normalize, resolve } from "node:path";

/** Claude Code's tools for working inside an agent's own folder. */
export const WORKSPACE_TOOLS = [
  "Bash",
  "PowerShell",
  "Read",
  "Write",
  "Edit",
  "Glob",
  "Grep",
];

/**
 * Each agent's own task workspace, like OpenMausBot's: a folder where it
 * writes and runs scripts and keeps the files it makes (CSV, reports …).
 */
export function taskWorkspace(agentId: string, home = homedir()): string {
  const safe = agentId.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 60) || "agent";
  const dir = join(home, ".kaamivo", "task-workspaces", safe);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Where an agent works: the folder the user chose, else its own one. */
export const workFolder = (agent: { id: string; folder?: string }) =>
  agent.folder || taskWorkspace(agent.id);

const lower = (p: string) => resolve(normalize(p)).toLowerCase();
/** inside the workspace (or the workspace itself) */
export const inside = (path: string, dir: string) => {
  if (!path) return false;
  const full = lower(isAbsolute(path) ? path : join(dir, path));
  const root = lower(dir);
  return (
    full === root || full.startsWith(`${root}\\`) || full.startsWith(`${root}/`)
  );
};

/** things that change the PC, delete, install or run other programs */
const RISKY = [
  /\b(remove-item|rmdir|rd|del|erase|rm)\b/i,
  /\b(format|diskpart|bcdedit|vssadmin|cipher)\b/i,
  /\breg(\.exe)?\s+(add|delete|import)\b|\bset-itemproperty\b|\bnew-itemproperty\b/i,
  /\b(shutdown|restart-computer|stop-computer|logoff)\b/i,
  /\b(set-executionpolicy|takeown|icacls|net\s+user|net\s+localgroup|schtasks|sc(\.exe)?\s+(create|delete|config))\b/i,
  /\b(stop-process|taskkill|kill)\b/i,
  /\b(invoke-expression|iex)\b|\|\s*(iex|sh|bash|powershell|pwsh|cmd)\b/i,
  /\b(start-process|runas|invoke-item)\b/i,
  /\b(winget|choco|scoop|msiexec)\b/i,
  /\b(pip|pip3|npm|pnpm|yarn)\s+(install|uninstall|i|add|remove)\b|\bpython\s+-m\s+pip\s+(install|uninstall)\b/i,
  /\bgit\s+(push|reset\s+--hard|clean)\b|\bnpm\s+publish\b/i,
  /\b(send-mailmessage|smtplib)\b/i,
];

/** inside scripts: deleting files, running other programs, sending mail */
const SCRIPT_RISKY = [
  /\b(os\.(remove|unlink|rmdir|removedirs|system|startfile)|shutil\.(rmtree|move)|subprocess|child_process|execSync|spawnSync)\b/i,
  /\.unlink\(|\.rmdir\(|\bfs\.(rm|rmSync|unlink|unlinkSync|rmdir|rmdirSync)\b/i,
  /\b(smtplib|winreg|ctypes)\b/i,
  /\b(remove-item|stop-process|start-process|invoke-expression|set-executionpolicy)\b/i,
];

/** absolute paths that point outside the workspace */
function pathsOutside(text: string, dir: string, home = homedir()): boolean {
  const paths = [
    // a drive letter, not the end of "https:" in a link
    ...[...text.matchAll(/(?<![A-Za-z])[A-Za-z]:[\\/][^\s"'`|;<>]*/g)].map(
      (m) => m[0],
    ),
    // the home folder: ~/…, $HOME/…, $env:USERPROFILE\…, %USERPROFILE%\…
    ...[
      ...text.matchAll(
        /(?<![\w.])(?:~|\$HOME|\$env:USERPROFILE|%USERPROFILE%)(?=[\\/])([^\s"'`|;<>]*)/gi,
      ),
    ].map((m) => join(home, m[1])),
    // Git Bash drives: /c/Users/… is C:\Users\…
    ...[...text.matchAll(/(?<![\w.:/~])\/([a-zA-Z])\/([^\s"'`|;<>]*)/g)].map(
      (m) => `${m[1].toUpperCase()}:/${m[2]}`,
    ),
  ];
  return paths.some((p) => !inside(p, dir));
}

/** a script the command runs, if it lives in the workspace */
function scriptOf(cmd: string, dir: string): string | null {
  const m =
    /\b(?:python3?|py|node|pwsh|powershell)(?:\.exe)?\s+(?:-[a-zA-Z]+\s+)*["']?([^\s"']+\.(?:py|js|mjs|cjs|ps1))/i.exec(
      cmd,
    );
  if (!m) return null;
  const path = isAbsolute(m[1]) ? m[1] : join(dir, m[1]);
  if (!inside(path, dir)) return null;
  try {
    return readFileSync(path, "utf8").slice(0, 400_000);
  } catch {
    return null;
  }
}

/**
 * A command that must ask every time, even with "Always allow": it
 * deletes, installs or starts programs, or runs a script that does (or a
 * script outside the agent's folder, which can't be checked).
 */
export function shellRisky(cmd: string, dir?: string): boolean {
  if (RISKY.some((r) => r.test(cmd))) return true;
  const runsScript =
    /\b(?:python3?|py|node|pwsh|powershell)(?:\.exe)?\s+(?:-[a-zA-Z]+\s+)*["']?[^\s"']+\.(?:py|js|mjs|cjs|ps1)/i.test(
      cmd,
    ) || /(^|[\s&;])\.?[\\/]?[^\s"']+\.(?:ps1|bat|cmd)\b/i.test(cmd);
  if (!runsScript) return false;
  const script = dir ? scriptOf(cmd, dir) : null;
  return script === null || SCRIPT_RISKY.some((r) => r.test(script));
}

/**
 * Can this step run without asking? Reading and writing inside the
 * workspace, the web, and commands or scripts that stay in the workspace
 * and don't delete, install or start other programs. Anything else shows
 * an Allow card.
 */
export function workspaceSafe(
  tool: string,
  input: Record<string, unknown>,
  dir: string,
): boolean {
  const str = (k: string) =>
    typeof input[k] === "string" ? (input[k] as string) : "";
  switch (tool) {
    case "WebSearch":
    case "WebFetch":
      return true;
    case "Read":
    case "Write":
    case "Edit":
    case "MultiEdit":
    case "NotebookEdit":
      return inside(str("file_path") || str("notebook_path"), dir);
    case "Glob":
    case "Grep":
      return !str("path") || inside(str("path"), dir);
    case "Bash":
    case "PowerShell": {
      const cmd = str("command");
      if (!cmd.trim()) return false;
      if (RISKY.some((r) => r.test(cmd))) return false;
      if (/(^|[\s;&|])cd\s+\.\.|set-location\s+\.\./i.test(cmd)) return false;
      if (pathsOutside(cmd, dir)) return false;
      const script = scriptOf(cmd, dir);
      if (script !== null) {
        if (SCRIPT_RISKY.some((r) => r.test(script))) return false;
        if (pathsOutside(script, dir)) return false;
      }
      return true;
    }
    default:
      return false;
  }
}
