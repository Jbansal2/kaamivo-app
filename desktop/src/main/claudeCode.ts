import { spawn, execFile } from "node:child_process";
import { WORKSPACE_TOOLS } from "./workspace";
import { existsSync, mkdirSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { ClaudeUsage, Step } from "@shared/types";
import type { Turn } from "./providers";

/**
 * "Use your Claude account": talk to Claude through the official Claude Code
 * app the person installed and signed in to themselves. Kaamivo never sees
 * their password or login token; it runs `claude -p` (print mode) with every
 * tool turned off, so the agent can only reply with text.
 */

export type AccountStatus = {
  installed: boolean;
  signedIn: boolean;
  email?: string;
};

/** Where Claude Code usually lives on Windows (and elsewhere). */
export function findClaudeCode(
  env: NodeJS.ProcessEnv = process.env,
  exists: (path: string) => boolean = existsSync,
): string | null {
  const home = env.USERPROFILE || env.HOME || homedir();
  const candidates = [
    env.KAAMIVO_CLAUDE_PATH,
    join(home, ".local", "bin", "claude.exe"),
    join(home, ".local", "bin", "claude"),
    env.APPDATA && join(env.APPDATA, "npm", "claude.cmd"),
    "/usr/local/bin/claude",
    "/opt/homebrew/bin/claude",
  ].filter((p): p is string => !!p);
  return candidates.find((p) => exists(p)) ?? null;
}

const quietEnv = () => {
  // use the person's Claude login, not a stray API key in the environment
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  return env;
};

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

/** "Nov 30, 5:10am" (local time) -> a Date, picking the right year. */
function parseReset(text: string, now: Date): Date | undefined {
  const m =
    /([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(
      text,
    );
  if (!m) return undefined;
  const month = MONTHS.indexOf(m[1].toLowerCase());
  if (month < 0) return undefined;
  let hour = Number(m[3]) % 12;
  if (m[5].toLowerCase() === "pm") hour += 12;
  const at = new Date(
    now.getFullYear(),
    month,
    Number(m[2]),
    hour,
    Number(m[4] ?? 0),
  );
  // "Jan 2" seen on Dec 30 means next year
  if (at.getTime() < now.getTime() - 40 * 86400e3)
    at.setFullYear(at.getFullYear() + 1);
  return at;
}

/**
 * Reads Claude Code's own `/usage` report ("Current session: 4% used ·
 * resets Nov 30, 5:10am"). It runs locally and costs nothing.
 */
export function parseUsageText(
  text: string,
  now = new Date(),
): Omit<ClaudeUsage, "checkedAt"> {
  const read = (label: RegExp) => {
    const line = text.split(/\r?\n/).find((l) => label.test(l));
    const pct = line && /(\d+(?:\.\d+)?)%\s*used/i.exec(line);
    if (!line || !pct) return undefined;
    const reset = parseReset(line.split(/resets/i)[1] ?? "", now);
    return {
      used: Math.min(1, Math.max(0, Number(pct[1]) / 100)),
      resetsAt: (reset ?? now).toISOString(),
    };
  };
  return {
    fiveHour: read(/^\s*current session/i),
    week: read(/^\s*current week \(all models\)/i) ?? read(/^\s*current week/i),
  };
}

/** Ask Claude Code for the plan's usage, the free way (`/usage`). */
export function claudeCodeUsage(
  path = findClaudeCode(),
): Promise<Omit<ClaudeUsage, "checkedAt"> | null> {
  if (!path) return Promise.resolve(null);
  const cwd = join(tmpdir(), "kaamivo-claude");
  mkdirSync(cwd, { recursive: true });
  return new Promise((resolve) => {
    const child = execFile(
      path,
      [
        "-p",
        "--output-format",
        "json",
        "--tools",
        "",
        "--strict-mcp-config",
        "--no-session-persistence",
      ],
      { cwd, timeout: 30_000, windowsHide: true, env: quietEnv() },
      (error, stdout) => {
        try {
          const result = JSON.parse(stdout)?.result;
          const usage =
            typeof result === "string" ? parseUsageText(result) : null;
          resolve(usage && (usage.fiveHour || usage.week) ? usage : null);
        } catch {
          resolve(null);
        }
        void error;
      },
    );
    child.stdin?.end("/usage");
  });
}

/** Is Claude Code installed and signed in? (`claude auth status`) */
export function claudeCodeStatus(
  path = findClaudeCode(),
): Promise<AccountStatus> {
  if (!path) return Promise.resolve({ installed: false, signedIn: false });
  return new Promise((resolve) => {
    execFile(
      path,
      ["auth", "status"],
      { timeout: 15_000, windowsHide: true, env: quietEnv() },
      (error, stdout) => {
        try {
          const info = JSON.parse(stdout) as {
            loggedIn?: boolean;
            email?: string;
          };
          resolve({
            installed: true,
            signedIn: !!info.loggedIn,
            email: typeof info.email === "string" ? info.email : undefined,
          });
        } catch {
          resolve({ installed: true, signedIn: false });
        }
        void error;
      },
    );
  });
}

/** Earlier turns as plain text, so print mode sees the whole conversation. */
export function transcript(turns: Turn[]): string {
  if (turns.length <= 1) return turns[0]?.text ?? "";
  const earlier = turns
    .slice(0, -1)
    .map((t) => `${t.role === "user" ? "User" : "You"}: ${t.text}`)
    .join("\n\n");
  return `Conversation so far:\n\n${earlier}\n\nReply to the user's latest message:\n\n${turns[turns.length - 1].text}`;
}

/** Text added by one line of Claude Code's stream-json output. */
/** A short, plain label for a tool call, like MausBot's activity list. */
export function stepLabel(
  name: string,
  input: Record<string, unknown>,
): string {
  const short = name.replace(/^mcp__kaamivo__/, "");
  const str = (k: string) =>
    typeof input[k] === "string" ? (input[k] as string) : "";
  switch (short) {
    case "apps_connected":
      return "Checking connected apps";
    case "apps_tools":
      return `Looking up ${str("app") || "app"} tools${str("search") ? ` for "${str("search")}"` : ""}`;
    case "apps_run":
      return `Running ${str("tool") || "app tool"}`;
    case "computer_screenshot":
      return "Looking at the screen";
    case "computer_click":
      return "Clicking";
    case "computer_type":
      return "Typing";
    case "computer_key":
      return `Pressing ${str("keys")}`;
    case "computer_scroll":
      return "Scrolling";
    case "vault_list":
      return "Checking saved logins";
    case "vault_type":
      return `Typing the saved ${str("field") || "password"}`;
    case "Bash":
    case "PowerShell":
      return `Running ${str("command").split("\n")[0].slice(0, 60) || short}`;
    case "Read":
      return `Reading ${str("file_path").split(/[\\/]/).pop() || "a file"}`;
    case "Write":
    case "Edit":
      return `Editing ${str("file_path").split(/[\\/]/).pop() || "a file"}`;
    case "WebSearch":
      return `Searching the web for "${str("query").slice(0, 60)}"`;
    case "WebFetch": {
      try {
        return `Reading ${new URL(str("url")).host}`;
      } catch {
        return "Reading a web page";
      }
    }
    default: {
      const other = /^mcp__(.+?)__(.+)$/.exec(name);
      return other ? `Running ${other[1]}: ${other[2]}` : `Running ${short}`;
    }
  }
}

export function textFromLine(line: string): {
  text?: string;
  error?: string;
  usage?: Omit<ClaudeUsage, "checkedAt">;
  /** a new model turn started (e.g. after a tool ran) */
  newTurn?: boolean;
  /** the whole reply's token counts (the final "result" line) */
  tokens?: { input: number; output: number };
  /** tools the model just called */
  started?: { id: string; label: string }[];
  /** ids of tool calls that finished */
  finished?: string[];
} {
  let json: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    json = JSON.parse(line);
  } catch {
    return {};
  }
  if (
    json?.type === "stream_event" &&
    json.event?.type === "content_block_delta" &&
    json.event.delta?.type === "text_delta"
  )
    return { text: json.event.delta.text ?? "" };
  if (json?.type === "stream_event" && json.event?.type === "message_start")
    return { newTurn: true };
  if (json?.type === "assistant" && Array.isArray(json.message?.content)) {
    const started = json.message.content
      .filter(
        (c: { type?: string; id?: unknown }) =>
          c?.type === "tool_use" && typeof c.id === "string",
      )
      .map(
        (c: {
          id: string;
          name?: string;
          input?: Record<string, unknown>;
        }) => ({
          id: c.id,
          label: stepLabel(String(c.name ?? "tool"), c.input ?? {}),
        }),
      );
    return started.length ? { started } : {};
  }
  if (json?.type === "user" && Array.isArray(json.message?.content)) {
    const finished = json.message.content
      .filter((c: { type?: string }) => c?.type === "tool_result")
      .map((c: { tool_use_id?: unknown }) => String(c.tool_use_id ?? ""))
      .filter(Boolean);
    return finished.length ? { finished } : {};
  }
  if (json?.type === "rate_limit_event") {
    const windows = json.rate_limit_info?.unifiedWindows ?? {};
    const win = (
      w: { utilization?: unknown; resetsAt?: unknown } | undefined,
    ) =>
      w && typeof w.utilization === "number" && typeof w.resetsAt === "number"
        ? {
            used: Math.min(1, Math.max(0, w.utilization)),
            resetsAt: new Date(w.resetsAt * 1000).toISOString(),
          }
        : undefined;
    const fiveHour = win(windows.five_hour);
    const week = win(windows.seven_day);
    return fiveHour || week ? { usage: { fiveHour, week } } : {};
  }
  if (json?.type === "result" && !json.is_error && json.usage) {
    const u = json.usage;
    const n = (v: unknown) => (typeof v === "number" && v >= 0 ? v : 0);
    return {
      tokens: {
        input:
          n(u.input_tokens) +
          n(u.cache_read_input_tokens) +
          n(u.cache_creation_input_tokens),
        output: n(u.output_tokens),
      },
    };
  }
  if (json?.type === "result" && json.is_error)
    return {
      error:
        typeof json.result === "string" && json.result
          ? json.result.slice(0, 300)
          : "Claude couldn't reply. Check that Claude Code is signed in.",
    };
  return {};
}

/** what Claude Code's --effort accepts */
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"];

/** Claude Code's read-only web tools, given to every agent. */
export const WEB_TOOLS = ["WebSearch", "WebFetch"];

export function streamClaudeCode(req: {
  model: string;
  system: string;
  turns: Turn[];
  signal?: AbortSignal;
  onText?: (text: string) => void;
  /** --effort: low, medium, high, xhigh or max */
  effort?: string;
  /** the agent's task folder: Claude Code runs there and may use code tools */
  workspace?: string;
  /** the reply's real token counts, when the service reports them */
  onTokens?: (tokens: { input: number; output: number }) => void;
  path?: string | null;
  /**
   * Turn tools on, asking Kaamivo (and so the user) before each one runs.
   * The --mcp-config file that points at Kaamivo's approval server.
   */
  mcpConfig?: string;
  /** with mcpConfig: also Claude Code's own tools (PowerShell, files) */
  computer?: boolean;
  /** the plan's usage, whenever Claude Code reports it */
  onUsage?: (usage: Omit<ClaudeUsage, "checkedAt">) => void;
  /** a tool started or finished (label is empty when it finished) */
  onStep?: (step: Step) => void;
}): Promise<string> {
  const path = req.path === undefined ? findClaudeCode() : req.path;
  if (!path)
    return Promise.reject(
      new Error(
        "Claude Code isn't installed on this PC. Install it and sign in, or add a Claude API key in Settings.",
      ),
    );
  // text-only replies run somewhere neutral; computer use starts at home
  const cwd =
    req.workspace ??
    (req.mcpConfig ? homedir() : join(tmpdir(), "kaamivo-claude"));
  mkdirSync(cwd, { recursive: true });
  // every agent can search the web and read pages; these only read, so
  // they run without an Allow card
  const webArgs = ["--allowedTools", WEB_TOOLS.join(",")];
  const toolArgs = req.mcpConfig
    ? [
        "--permission-mode",
        "default",
        "--permission-prompt-tool",
        "mcp__kaamivo__approve",
        "--mcp-config",
        req.mcpConfig,
        // app tools (from Kaamivo's helper) and the web, unless the
        // computer is allowed (then Claude Code's own tools too)
        ...(req.computer
          ? []
          : [
              "--tools",
              [...(req.workspace ? WORKSPACE_TOOLS : []), ...WEB_TOOLS].join(
                ",",
              ),
            ]),
        ...webArgs,
      ]
    : ["--tools", WEB_TOOLS.join(","), ...webArgs];

  return new Promise((resolve, reject) => {
    const child = spawn(
      path,
      [
        "-p",
        "--output-format",
        "stream-json",
        "--verbose",
        "--include-partial-messages",
        ...toolArgs,
        "--strict-mcp-config",
        "--no-session-persistence",
        "--model",
        req.model,
        "--system-prompt",
        req.system,
        ...(req.effort && EFFORTS.includes(req.effort)
          ? ["--effort", req.effort]
          : []),
      ],
      { cwd, env: quietEnv(), windowsHide: true },
    );
    let full = "";
    let buffer = "";
    let failure = "";
    let stderr = "";
    const onAbort = () => child.kill();
    req.signal?.addEventListener("abort", onAbort, { once: true });

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const { text, error, usage, newTurn, started, finished, tokens } =
          textFromLine(line);
        if (usage) req.onUsage?.(usage);
        if (tokens) req.onTokens?.(tokens);
        for (const s of started ?? [])
          req.onStep?.({ id: s.id, label: s.label, status: "running" });
        for (const id of finished ?? [])
          req.onStep?.({ id, label: "", status: "done" });
        // keep each step's words apart instead of gluing sentences together
        if (newTurn && full && !/\s$/.test(full)) {
          full += "\n\n";
          req.onText?.("\n\n");
        }
        if (text) {
          full += text;
          req.onText?.(text);
        }
        if (error) failure = error;
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr = (stderr + chunk).slice(-2000);
    });
    child.on("error", (error) =>
      reject(new Error(`Couldn't start Claude Code: ${error.message}`)),
    );
    child.on("close", (code) => {
      req.signal?.removeEventListener("abort", onAbort);
      if (buffer) {
        const { text, error, tokens } = textFromLine(buffer);
        if (tokens) req.onTokens?.(tokens);
        if (text) {
          full += text;
          req.onText?.(text);
        }
        if (error) failure = error;
      }
      if (req.signal?.aborted) {
        const abort = new Error("Stopped");
        abort.name = "AbortError";
        return reject(abort);
      }
      if (failure) return reject(new Error(failure));
      if (code !== 0 && !full)
        return reject(
          new Error(
            /log ?in|auth|sign/i.test(stderr)
              ? "Claude Code isn't signed in. Open it once and sign in, then try again."
              : `Claude Code stopped unexpectedly${stderr ? `: ${stderr.trim().split("\n").pop()}` : "."}`,
          ),
        );
      resolve(full);
    });
    child.stdin.end(transcript(req.turns));
  });
}
