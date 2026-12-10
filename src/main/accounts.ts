/**
 * AI that works without an API key, like OpenMausBot:
 * - ChatGPT plan, through the Codex app the person signed in to (`codex login`)
 * - Google account, through the Gemini CLI the person signed in to (`gemini`)
 * - Ollama and LM Studio, running on this computer
 */
import { spawn, execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { providerById, type ProviderId } from "@shared/models";
import type { Step } from "@shared/types";
import { transcript } from "./claudeCode";
import type { Turn } from "./providers";

export type AccountInfo = {
  installed: boolean;
  signedIn: boolean;
  email?: string;
  /** local servers: is it answering, and what models it has */
  running?: boolean;
  models?: string[];
  /** a short line for the settings row, e.g. "Not running" */
  detail?: string;
};

type Exists = (path: string) => boolean;

/** Finds a command-line app on PATH or in npm's global folder. */
export function findCli(
  name: string,
  env: NodeJS.ProcessEnv = process.env,
  exists: Exists = existsSync,
): string | null {
  const dirs = [
    ...(env.PATH ?? env.Path ?? "").split(delimiter),
    env.APPDATA && join(env.APPDATA, "npm"),
    env.LOCALAPPDATA && join(env.LOCALAPPDATA, "Programs", "Ollama"),
  ].filter((d): d is string => !!d && !!d.trim());
  const exts =
    process.platform === "win32" ? [".cmd", ".exe", ".bat", ""] : [""];
  for (const dir of dirs)
    for (const ext of exts) {
      const p = join(dir.trim().replace(/^"|"$/g, ""), name + ext);
      if (exists(p)) return p;
    }
  return null;
}

const home = (env: NodeJS.ProcessEnv) =>
  env.USERPROFILE || env.HOME || homedir();

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

/** The email inside a sign-in token (JWT), if there is one. */
export function emailFromJwt(token: unknown): string | undefined {
  if (typeof token !== "string") return undefined;
  try {
    const body = token.split(".")[1];
    const json = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return typeof json.email === "string" ? json.email : undefined;
  } catch {
    return undefined;
  }
}

/** Codex: installed, and signed in with ChatGPT (~/.codex/auth.json)? */
export function codexStatus(
  env: NodeJS.ProcessEnv = process.env,
  exists: Exists = existsSync,
): AccountInfo {
  const installed = !!findCli("codex", env, exists);
  const dir = env.CODEX_HOME || join(home(env), ".codex");
  const auth = readJson(join(dir, "auth.json")) as {
    OPENAI_API_KEY?: string | null;
    tokens?: { id_token?: unknown; access_token?: unknown } | null;
  } | null;
  const tokens = auth?.tokens;
  const signedIn = !!(tokens?.access_token || auth?.OPENAI_API_KEY);
  return {
    installed,
    signedIn: installed && signedIn,
    email: emailFromJwt(tokens?.id_token),
  };
}

/** Gemini CLI: installed, and signed in with Google (~/.gemini)? */
export function geminiCliStatus(
  env: NodeJS.ProcessEnv = process.env,
  exists: Exists = existsSync,
): AccountInfo {
  const installed = !!findCli("gemini", env, exists);
  const dir = join(home(env), ".gemini");
  const signedIn = exists(join(dir, "oauth_creds.json"));
  const accounts = readJson(join(dir, "google_accounts.json")) as {
    active?: unknown;
  } | null;
  return {
    installed,
    signedIn: installed && signedIn,
    email: typeof accounts?.active === "string" ? accounts.active : undefined,
  };
}

/** Is Ollama / LM Studio answering, and which models does it have? */
export async function localStatus(
  provider: "ollama" | "lmstudio",
  fetcher: typeof fetch = fetch,
): Promise<AccountInfo> {
  const installed =
    provider === "ollama" ? !!findCli("ollama") : !!findCli("lms");
  const url =
    provider === "ollama"
      ? "http://127.0.0.1:11434/api/tags"
      : "http://127.0.0.1:1234/v1/models";
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as {
      models?: { name?: string }[];
      data?: { id?: string }[];
    };
    const models = (
      provider === "ollama"
        ? (body.models ?? []).map((m) => m.name)
        : (body.data ?? []).map((m) => m.id)
    )
      .filter((m): m is string => typeof m === "string" && !!m)
      // embedding models can't chat
      .filter((m) => !/embed/i.test(m));
    return {
      installed: true,
      running: true,
      signedIn: models.length > 0,
      models,
      detail: models.length ? undefined : "No models yet",
    };
  } catch {
    return {
      installed,
      running: false,
      signedIn: false,
      detail: installed ? "Not running" : "Not installed",
    };
  }
}

export async function accountStatus(
  id: ProviderId,
): Promise<AccountInfo | null> {
  if (id === "codex") return codexStatus();
  if (id === "geminicli") return geminiCliStatus();
  if (id === "ollama" || id === "lmstudio") return localStatus(id);
  return null;
}

/** What one line of `codex exec --json` says. */
export function codexLine(line: string): {
  text?: string;
  error?: string;
  tokens?: { input: number; output: number };
  started?: { id: string; label: string };
  finished?: string;
} {
  let ev: Record<string, unknown>;
  try {
    ev = JSON.parse(line);
  } catch {
    return {};
  }
  const type = ev.type;
  const item = (ev.item ?? {}) as Record<string, unknown>;
  if (type === "item.completed" && item.type === "agent_message")
    return { text: String(item.text ?? "") };
  if (type === "item.started" || type === "item.completed") {
    const label =
      item.type === "command_execution"
        ? "Running a command"
        : item.type === "web_search"
          ? "Searching the web"
          : item.type === "file_change"
            ? "Changing a file"
            : item.type === "mcp_tool_call"
              ? "Using a tool"
              : "";
    if (!label) return {};
    const id = String(item.id ?? label);
    return type === "item.started"
      ? { started: { id, label } }
      : { finished: id };
  }
  if (type === "turn.completed") {
    const u = (ev.usage ?? {}) as Record<string, number>;
    return {
      tokens: { input: u.input_tokens ?? 0, output: u.output_tokens ?? 0 },
    };
  }
  if (type === "turn.failed")
    return {
      error: String(
        ((ev.error ?? {}) as { message?: string }).message ?? "Codex failed.",
      ),
    };
  if (type === "error") return { error: String(ev.message ?? "Codex failed.") };
  // older Codex: {"msg": {"type": "agent_message", "message": "..."}}
  const msg = ev.msg as Record<string, unknown> | undefined;
  if (msg?.type === "agent_message") return { text: String(msg.message ?? "") };
  if (msg?.type === "error") return { error: String(msg.message ?? "") };
  return {};
}

/** What one line of `gemini --output-format stream-json` says. */
export function geminiLine(line: string): {
  text?: string;
  error?: string;
  tokens?: { input: number; output: number };
  started?: { id: string; label: string };
  finished?: string;
} {
  let ev: Record<string, unknown>;
  try {
    ev = JSON.parse(line);
  } catch {
    // an older Gemini CLI prints plain text
    return line.trim() ? { text: `${line}\n` } : {};
  }
  if (ev.type === "message" && ev.role === "assistant")
    return { text: String(ev.content ?? "") };
  if (ev.type === "tool_use") {
    const id = String(ev.tool_id ?? ev.tool_name ?? "tool");
    return {
      started: {
        id,
        label: /search/i.test(String(ev.tool_name))
          ? "Searching the web"
          : "Using a tool",
      },
    };
  }
  if (ev.type === "tool_result")
    return { finished: String(ev.tool_id ?? ev.tool_name ?? "tool") };
  if (ev.type === "result") {
    const stats = (ev.stats ?? {}) as Record<string, number>;
    if (ev.status === "error")
      return {
        error: String(
          ((ev.error ?? {}) as { message?: string }).message ??
            "Gemini failed.",
        ),
      };
    return stats.input_tokens || stats.output_tokens
      ? {
          tokens: {
            input: stats.input_tokens ?? 0,
            output: stats.output_tokens ?? 0,
          },
        }
      : {};
  }
  if (ev.type === "error")
    return { error: String(ev.message ?? "Gemini failed.") };
  return {};
}

const SAFE_ARG = /^[\w.:/-]+$/;

/** The words a CLI app reads on stdin: the instructions, then the chat. */
export function cliPrompt(system: string, turns: Turn[]): string {
  return `<instructions>\n${system}\n</instructions>\n\n${transcript(turns)}`;
}

/** Streams one reply from Codex (ChatGPT plan) or the Gemini CLI. */
export function streamAccountCli(req: {
  provider: "codex" | "geminicli";
  model: string;
  system: string;
  turns: Turn[];
  signal?: AbortSignal;
  onText?: (text: string) => void;
  onTokens?: (tokens: { input: number; output: number }) => void;
  onStep?: (step: Step) => void;
  path?: string | null;
}): Promise<string> {
  const codex = req.provider === "codex";
  const name = providerById(req.provider)?.short ?? req.provider;
  const path =
    req.path === undefined ? findCli(codex ? "codex" : "gemini") : req.path;
  if (!path)
    return Promise.reject(
      new Error(
        `${codex ? "Codex" : "Gemini CLI"} isn't installed on this PC. Set it up in Settings → AI.`,
      ),
    );
  const model =
    req.model && req.model !== "auto" && SAFE_ARG.test(req.model)
      ? req.model
      : "";
  const args = codex
    ? [
        "exec",
        "--json",
        "--skip-git-repo-check",
        "--sandbox",
        "read-only",
        ...(model ? ["-m", model] : []),
        "-",
      ]
    : [
        "-p",
        "Reply as the assistant to the conversation above.",
        "--output-format",
        "stream-json",
        ...(model ? ["-m", model] : []),
      ];
  const cwd = join(tmpdir(), "kaamivo-cli");
  mkdirSync(cwd, { recursive: true });
  const parse = codex ? codexLine : geminiLine;
  // .cmd files (npm) only start through the shell on Windows; every argument
  // here is fixed or checked, and the chat itself goes in on stdin
  const isCmd = /\.(cmd|bat)$/i.test(path);
  const quote = (a: string) => (/[\s"]/.test(a) ? `"${a}"` : a);

  return new Promise((resolve, reject) => {
    const child = isCmd
      ? spawn([path, ...args].map(quote).join(" "), {
          cwd,
          shell: true,
          windowsHide: true,
        })
      : spawn(path, args, { cwd, windowsHide: true });
    let full = "";
    let buffer = "";
    let failure = "";
    let stderr = "";
    const onAbort = () => {
      if (process.platform === "win32" && child.pid)
        execFile("taskkill", ["/pid", String(child.pid), "/T", "/F"], () => {});
      else child.kill();
    };
    req.signal?.addEventListener("abort", onAbort, { once: true });
    const take = (line: string) => {
      const r = parse(line);
      if (r.started)
        req.onStep?.({
          id: r.started.id,
          label: r.started.label,
          status: "running",
        });
      if (r.finished)
        req.onStep?.({ id: r.finished, label: "", status: "done" });
      if (r.tokens) req.onTokens?.(r.tokens);
      if (r.error) failure = r.error;
      if (r.text) {
        // Codex sends whole messages; keep them apart
        const piece =
          codex && full && !/\s$/.test(full) ? `\n\n${r.text}` : r.text;
        full += piece;
        req.onText?.(piece);
      }
    };
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) take(line);
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      stderr = (stderr + chunk).slice(-2000);
    });
    child.on("error", (error) =>
      reject(new Error(`Couldn't start ${name}: ${error.message}`)),
    );
    child.on("close", (code) => {
      req.signal?.removeEventListener("abort", onAbort);
      if (buffer) take(buffer);
      if (req.signal?.aborted) {
        const abort = new Error("Stopped");
        abort.name = "AbortError";
        return reject(abort);
      }
      if (failure && !full) return reject(new Error(failure));
      if (code !== 0 && !full) {
        const last = stderr.trim().split(/\r?\n/).pop() ?? "";
        return reject(
          new Error(
            /log ?in|auth|sign|credential/i.test(stderr)
              ? `${name} isn't signed in. Open Settings → AI and sign in, then try again.`
              : `${name} stopped unexpectedly${last ? `: ${last}` : "."}`,
          ),
        );
      }
      resolve(full.trim());
    });
    child.stdin.on("error", () => {});
    child.stdin.end(cliPrompt(req.system, req.turns));
  });
}

/**
 * Opens a terminal for one of a provider's setup steps. Like OpenMausBot, it
 * doesn't run anything: the app copies the command and the person pastes it.
 */
export function openSetupTerminal(
  provider: ProviderId,
  step: "install" | "signIn" | "start" | "pull",
): boolean {
  const command = providerById(provider)?.setup?.[step];
  if (!command) return false;
  const hello = "Paste the command (Ctrl+V) and press Enter.";
  if (process.platform === "win32") {
    const child = spawn(
      "cmd.exe",
      [
        "/d",
        "/c",
        "start",
        "Kaamivo setup",
        "powershell",
        "-NoExit",
        "-Command",
        `Write-Host '${hello}'`,
      ],
      { cwd: homedir(), detached: true, stdio: "ignore" },
    );
    child.unref();
    return true;
  }
  const child = spawn(
    process.platform === "darwin" ? "open" : "x-terminal-emulator",
    process.platform === "darwin" ? ["-a", "Terminal", homedir()] : [],
    { detached: true, stdio: "ignore" },
  );
  child.unref();
  return true;
}
