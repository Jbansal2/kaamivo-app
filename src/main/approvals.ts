import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import type { Approval, StreamEvent } from "@shared/types";
import type { Vault } from "./vault";
import { toolkitSlug as appSlug, type AppTool } from "./composio";
import { summarize } from "./approvalSummary";
import { workspaceSafe } from "./workspace";
import { ruleFor, type AlwaysRule, type ApprovalRules } from "./approvalRules";

/**
 * Lets Claude Code ask the user before it touches the computer.
 *
 * Claude Code is started with `--permission-prompt-tool mcp__kaamivo__approve`.
 * Before any tool runs (a PowerShell command, a file write, ...) it calls that
 * tool on a tiny MCP server (APPROVE_SCRIPT below, run with Electron's own
 * Node). The script asks this local server (127.0.0.1 only, secret token per
 * reply), which shows an Allow / Deny card in the chat and waits for the user.
 * Anything not allowed within 5 minutes is denied.
 */

/**
 * PowerShell that every desktop action starts with: Windows Forms for the
 * screen and keyboard, and two user32 calls for the mouse. DPI-aware, so
 * screenshot pixels and click positions match on scaled displays.
 */
export const PS_HELPERS = [
  "$ErrorActionPreference = 'Stop'",
  "Add-Type -AssemblyName System.Windows.Forms, System.Drawing",
  "Add-Type -TypeDefinition @'",
  "using System; using System.Runtime.InteropServices;",
  "public static class KW {",
  '  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();',
  '  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);',
  '  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint dx, uint dy, int d, UIntPtr e);',
  '  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);',
  "  public struct POINT { public int X; public int Y; }",
  '  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);',
  // move the pointer visibly, easing out, like a hand on a mouse
  "  public static void Glide(int x, int y) {",
  "    POINT p; GetCursorPos(out p);",
  "    double dist = Math.Sqrt((double)(x - p.X) * (x - p.X) + (double)(y - p.Y) * (y - p.Y));",
  "    int ms = (int)Math.Min(700, 220 + dist / 3);",
  "    int steps = Math.Max(10, ms / 12);",
  "    for (int i = 1; i <= steps; i++) {",
  "      double t = (double)i / steps; double e = 1 - Math.Pow(1 - t, 3);",
  "      SetCursorPos((int)Math.Round(p.X + (x - p.X) * e), (int)Math.Round(p.Y + (y - p.Y) * e));",
  "      System.Threading.Thread.Sleep(ms / steps);",
  "    }",
  "    SetCursorPos(x, y);",
  "  }",
  "}",
  "'@",
  "[KW]::SetProcessDPIAware() | Out-Null",
  "",
].join("\r\n");

/** The stdio MCP server Claude Code talks to. Plain CommonJS, no deps. */
export const APPROVE_SCRIPT =
  "const PS_HELPERS = " +
  JSON.stringify(PS_HELPERS) +
  ";\n" +
  String.raw`
const http = require("node:http");
const { spawn } = require("node:child_process");
const url = process.env.KAAMIVO_APPROVAL_URL;
const token = process.env.KAAMIVO_APPROVAL_TOKEN;
let buffer = "";
// screen pixels per screenshot pixel, from the latest screenshot
let scale = 1;
const send = (msg) => process.stdout.write(JSON.stringify(msg) + "\n");

function ask(body) {
  return new Promise((resolve) => {
    const data = JSON.stringify(body);
    const req = http.request(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-kaamivo-token": token, "content-length": Buffer.byteLength(data) },
    }, (res) => {
      let raw = "";
      res.on("data", (c) => (raw += c));
      res.on("end", () => {
        try { resolve(JSON.parse(raw).allow === true); } catch { resolve(false); }
      });
    });
    req.on("error", () => resolve(false));
    req.end(data);
  });
}

const DESKTOP_ON = process.env.KAAMIVO_DESKTOP === "1";
function appsCall(body) {
  return new Promise((resolve) => {
    const data = JSON.stringify(body);
    const req = http.request(url.replace(/approve$/, "apps"), {
      method: "POST",
      headers: { "content-type": "application/json", "x-kaamivo-token": token, "content-length": Buffer.byteLength(data) },
    }, (res) => {
      let raw = "";
      res.on("data", (c) => (raw += c));
      res.on("end", () => {
        try { resolve(JSON.parse(raw)); } catch { resolve({ error: "Connected apps didn't answer." }); }
      });
    });
    req.on("error", () => resolve({ error: "Connected apps didn't answer." }));
    req.end(data);
  });
}
const APPS = {
  apps_connected: {
    description: "List the apps the user has connected in Kaamivo (Google Calendar, Gmail, Slack, ...). Use their tools instead of opening the app in a browser.",
    schema: { type: "object", properties: {} },
    async run() {
      const res = await appsCall({ action: "connected" });
      if (res.error) throw new Error(res.error);
      const names = res.apps || [];
      return [{ type: "text", text: names.length ? "Connected apps: " + names.join(", ") : "No apps are connected. The user can connect them in Kaamivo: Connect apps (bottom left)." }];
    },
  },
  apps_tools: {
    description: "See what a connected app can do: its tool names, what each does, and the arguments it takes. search narrows the list (e.g. 'event', 'create').",
    schema: { type: "object", properties: { app: { type: "string", description: "e.g. Google Calendar" }, search: { type: "string" } }, required: ["app"] },
    async run(input) {
      const res = await appsCall({ action: "tools", app: input.app, search: input.search || "" });
      if (res.error) throw new Error(res.error);
      return [{ type: "text", text: JSON.stringify(res.tools || [], null, 1).slice(0, 60000) }];
    },
  },
  apps_run: {
    description: "Run one tool of a connected app, e.g. tool GOOGLECALENDAR_CREATE_EVENT with its arguments. Look the tool up with apps_tools first. The user approves it before it runs.",
    schema: { type: "object", properties: { tool: { type: "string" }, arguments: { type: "object" } }, required: ["tool"] },
    async run(input) {
      const res = await appsCall({ action: "run", tool: input.tool, arguments: input.arguments || {} });
      if (res.error) throw new Error(res.error);
      return [{ type: "text", text: JSON.stringify(res.result ?? res, null, 1).slice(0, 60000) }];
    },
  },
};

function vaultCall(body) {
  return new Promise((resolve) => {
    const data = JSON.stringify(body);
    const req = http.request(url.replace(/approve$/, "vault"), {
      method: "POST",
      headers: { "content-type": "application/json", "x-kaamivo-token": token, "content-length": Buffer.byteLength(data) },
    }, (res) => {
      let raw = "";
      res.on("data", (c) => (raw += c));
      res.on("end", () => {
        try { resolve(JSON.parse(raw)); } catch { resolve({ error: "The Vault didn't answer." }); }
      });
    });
    req.on("error", () => resolve({ error: "The Vault didn't answer." }));
    req.end(data);
  });
}

function ps(body, extraEnv) {
  return new Promise((resolve, reject) => {
    const encoded = Buffer.from(PS_HELPERS + body, "utf16le").toString("base64");
    const child = spawn("powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded],
      { windowsHide: true, env: { ...process.env, ...(extraEnv || {}) } });
    let out = "", err = "";
    child.stdout.on("data", (c) => (out += c));
    child.stderr.on("data", (c) => (err += c));
    child.on("error", reject);
    child.on("close", (code) => code === 0 ? resolve(out.trim()) : reject(new Error((err || out || "PowerShell failed").trim().slice(0, 400))));
  });
}

const num = (v, name) => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(name + " must be a number");
  return Math.round(n);
};
const at = (input) => ({ x: Math.round(num(input.x, "x") * scale), y: Math.round(num(input.y, "y") * scale) });

// SendKeys treats these as commands; wrap them so they are typed as-is
const escapeKeys = (text) => String(text).replace(/[+^%~(){}[\]]/g, (c) => "{" + c + "}").replace(/\r?\n/g, "{ENTER}");
const NAMED = { enter: "{ENTER}", return: "{ENTER}", tab: "{TAB}", esc: "{ESC}", escape: "{ESC}", backspace: "{BACKSPACE}",
  delete: "{DELETE}", del: "{DELETE}", up: "{UP}", down: "{DOWN}", left: "{LEFT}", right: "{RIGHT}", home: "{HOME}",
  end: "{END}", pageup: "{PGUP}", pagedown: "{PGDN}", space: " " };
function keyCombo(combo) {
  const parts = String(combo).toLowerCase().split("+").map((p) => p.trim()).filter(Boolean);
  let mods = "", key = "";
  for (const p of parts) {
    if (p === "ctrl" || p === "control") mods += "^";
    else if (p === "shift") mods += "+";
    else if (p === "alt") mods += "%";
    else if (NAMED[p]) key = NAMED[p];
    else if (/^f([1-9]|1[0-2])$/.test(p)) key = "{" + p.toUpperCase() + "}";
    else if (p.length === 1) key = escapeKeys(p);
    else throw new Error("Unknown key: " + p);
  }
  if (!key) throw new Error("Say which key to press, e.g. ctrl+l or enter");
  return mods + key;
}

// SendKeys can't press the Windows key, so win shortcuts use keybd_event
const VK = { win: 0x5b, windows: 0x5b, ctrl: 0x11, control: 0x11, shift: 0x10, alt: 0x12, enter: 0x0d, tab: 0x09,
  esc: 0x1b, escape: 0x1b, space: 0x20, up: 0x26, down: 0x28, left: 0x25, right: 0x27 };
function winCombo(combo) {
  const codes = String(combo).toLowerCase().split("+").map((p) => p.trim()).filter(Boolean).map((p) => {
    if (VK[p]) return VK[p];
    if (/^[a-z0-9]$/.test(p)) return p.toUpperCase().charCodeAt(0);
    throw new Error("Unknown key: " + p);
  });
  const down = codes.map((c) => "[KW]::keybd_event(" + c + ",0,0,[UIntPtr]::Zero)");
  const up = codes.slice().reverse().map((c) => "[KW]::keybd_event(" + c + ",0,2,[UIntPtr]::Zero)");
  return down.join("\r\n") + "\r\nStart-Sleep -Milliseconds 60\r\n" + up.join("\r\n");
}

const DESKTOP = {
  computer_screenshot: {
    description: "Take a screenshot of the main screen. Use its pixel coordinates for computer_click and computer_scroll.",
    schema: { type: "object", properties: {} },
    async run() {
      const json = await ps([
        "$s = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds",
        "$bmp = New-Object System.Drawing.Bitmap $s.Width, $s.Height",
        "$g = [System.Drawing.Graphics]::FromImage($bmp)",
        "$g.CopyFromScreen($s.X, $s.Y, 0, 0, $bmp.Size)",
        "$k = [Math]::Min(1.0, 1280 / $s.Width)",
        "$w = [int]($s.Width * $k); $h = [int]($s.Height * $k)",
        "$small = New-Object System.Drawing.Bitmap $w, $h",
        "$g2 = [System.Drawing.Graphics]::FromImage($small)",
        "$g2.InterpolationMode = 'HighQualityBicubic'",
        "$g2.DrawImage($bmp, 0, 0, $w, $h)",
        "$ms = New-Object System.IO.MemoryStream",
        "$small.Save($ms, [System.Drawing.Imaging.ImageFormat]::Jpeg)",
        "@{ width = $s.Width; w = $w; h = $h; data = [Convert]::ToBase64String($ms.ToArray()) } | ConvertTo-Json -Compress",
      ].join("\r\n"));
      const shot = JSON.parse(json);
      scale = shot.width / shot.w;
      return [
        { type: "image", data: shot.data, mimeType: "image/jpeg" },
        { type: "text", text: "Screenshot " + shot.w + "x" + shot.h + ". Click using these coordinates." },
      ];
    },
  },
  computer_click: {
    description: "Click on the screen at x, y (coordinates from the latest screenshot). button: left (default) or right. double: true for a double-click.",
    schema: { type: "object", properties: { x: { type: "number" }, y: { type: "number" }, button: { type: "string", enum: ["left", "right"] }, double: { type: "boolean" } }, required: ["x", "y"] },
    async run(input) {
      const p = at(input);
      const codes = input.button === "right" ? [8, 16] : [2, 4];
      const once = "[KW]::mouse_event(" + codes[0] + ",0,0,0,[UIntPtr]::Zero); [KW]::mouse_event(" + codes[1] + ",0,0,0,[UIntPtr]::Zero)";
      await ps("[KW]::Glide(" + p.x + ", " + p.y + ")\r\nStart-Sleep -Milliseconds 80\r\n" + once +
        (input.double ? "\r\nStart-Sleep -Milliseconds 90\r\n" + once : ""));
      return [{ type: "text", text: "Clicked at " + input.x + ", " + input.y + "." }];
    },
  },
  computer_type: {
    description: "Type text with the keyboard into whatever has focus. A new line presses Enter.",
    schema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
    async run(input) {
      await ps("[System.Windows.Forms.SendKeys]::SendWait($env:KW_TEXT)", { KW_TEXT: escapeKeys(input.text || "") });
      return [{ type: "text", text: "Typed." }];
    },
  },
  computer_key: {
    description: "Press a key or shortcut, e.g. win (Start menu), enter, tab, esc, ctrl+l, ctrl+c, alt+tab, alt+f4, f5, win+d.",
    schema: { type: "object", properties: { keys: { type: "string" } }, required: ["keys"] },
    async run(input) {
      if (/(^|\+)\s*win(dows)?\s*(\+|$)/i.test(String(input.keys)))
        await ps(winCombo(input.keys));
      else
        await ps("[System.Windows.Forms.SendKeys]::SendWait($env:KW_TEXT)", { KW_TEXT: keyCombo(input.keys) });
      return [{ type: "text", text: "Pressed " + input.keys + "." }];
    },
  },
  vault_list: {
    description: "List the names of the logins and secrets saved in the user's Vault (never the passwords themselves).",
    schema: { type: "object", properties: {} },
    async run() {
      const res = await vaultCall({ action: "list" });
      if (res.error) throw new Error(res.error);
      const lines = (res.items || []).map((i) => "- " + i.name + (i.kind === "login" ? " (login" + (i.username ? ": " + i.username : "") + (i.site ? " @ " + i.site : "") + ")" : " (secret)"));
      return [{ type: "text", text: lines.length ? lines.join("\n") : "The Vault is empty." }];
    },
  },
  vault_type: {
    description: "Type a saved login's password or username, or a saved secret, from the user's Vault into whatever has focus. You never see the value. Click the field first. field: password (default for logins), username, or secret.",
    schema: { type: "object", properties: { name: { type: "string" }, field: { type: "string", enum: ["password", "username", "secret"] } }, required: ["name"] },
    async run(input) {
      const res = await vaultCall({ action: "type", name: input.name, field: input.field || "password" });
      if (res.error) throw new Error(res.error);
      await ps("[System.Windows.Forms.SendKeys]::SendWait($env:KW_TEXT)", { KW_TEXT: escapeKeys(res.value || "") });
      return [{ type: "text", text: "Typed the saved " + (input.field || "password") + " for " + input.name + "." }];
    },
  },
  computer_scroll: {
    description: "Scroll at x, y (coordinates from the latest screenshot). direction: up or down. amount: notches (default 3).",
    schema: { type: "object", properties: { x: { type: "number" }, y: { type: "number" }, direction: { type: "string", enum: ["up", "down"] }, amount: { type: "number" } }, required: ["x", "y", "direction"] },
    async run(input) {
      const p = at(input);
      const notches = Math.max(1, Math.min(20, Math.round(Number(input.amount) || 3)));
      const delta = (input.direction === "up" ? 120 : -120) * notches;
      await ps("[KW]::Glide(" + p.x + ", " + p.y + ")\r\nStart-Sleep -Milliseconds 60\r\n[KW]::mouse_event(0x0800,0,0," + delta + ",[UIntPtr]::Zero)");
      return [{ type: "text", text: "Scrolled " + input.direction + "." }];
    },
  },
};

async function handle(msg) {
  if (msg.method === "initialize") {
    send({ jsonrpc: "2.0", id: msg.id, result: {
      protocolVersion: (msg.params && msg.params.protocolVersion) || "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "kaamivo", version: "1.0.0" },
    } });
  } else if (msg.method === "tools/list") {
    const tools = [{
      name: "approve",
      description: "Asks the Kaamivo user to allow or deny a tool call.",
      inputSchema: { type: "object", properties: {
        tool_name: { type: "string" }, input: { type: "object" }, tool_use_id: { type: "string" },
      }, required: ["tool_name", "input"] },
    }];
    for (const [name, t] of Object.entries(APPS))
      tools.push({ name, description: t.description, inputSchema: t.schema });
    if (process.platform === "win32" && DESKTOP_ON)
      for (const [name, t] of Object.entries(DESKTOP))
        tools.push({ name, description: t.description, inputSchema: t.schema });
    send({ jsonrpc: "2.0", id: msg.id, result: { tools } });
  } else if (msg.method === "tools/call") {
    const name = msg.params && msg.params.name;
    const args = (msg.params && msg.params.arguments) || {};
    if (name === "approve") {
      const allow = await ask({ tool_name: args.tool_name, input: args.input || {} });
      const decision = allow
        ? { behavior: "allow", updatedInput: args.input || {} }
        : { behavior: "deny", message: "The user said no to this action. Don't retry it; ask what they want instead." };
      send({ jsonrpc: "2.0", id: msg.id, result: { content: [{ type: "text", text: JSON.stringify(decision) }] } });
    } else if (APPS[name]) {
      try {
        send({ jsonrpc: "2.0", id: msg.id, result: { content: await APPS[name].run(args) } });
      } catch (e) {
        send({ jsonrpc: "2.0", id: msg.id, result: { isError: true, content: [{ type: "text", text: String((e && e.message) || e) }] } });
      }
    } else if (DESKTOP_ON && DESKTOP[name]) {
      // Claude Code has already asked the user (through approve) before calling this
      try {
        send({ jsonrpc: "2.0", id: msg.id, result: { content: await DESKTOP[name].run(args) } });
      } catch (e) {
        send({ jsonrpc: "2.0", id: msg.id, result: { isError: true, content: [{ type: "text", text: String((e && e.message) || e) }] } });
      }
    } else {
      send({ jsonrpc: "2.0", id: msg.id, error: { code: -32602, message: "Unknown tool" } });
    }
  } else if (msg.id !== undefined) {
    send({ jsonrpc: "2.0", id: msg.id, error: { code: -32601, message: "Method not found" } });
  }
}
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let i;
  while ((i = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, i).trim();
    buffer = buffer.slice(i + 1);
    if (line) { try { void handle(JSON.parse(line)); } catch {} }
  }
});
`;

/** What the card shows: the command, file or action, not raw JSON. */
export function describe(tool: string, input: Record<string, unknown>): string {
  const n = (k: string) => (typeof input[k] === "number" ? input[k] : "?");
  const short = tool.replace(/^mcp__kaamivo__/, "");
  // a tool from one of the user's own MCP servers
  const other = /^mcp__([^_]+(?:_[^_]+)*?)__(.+)$/.exec(tool);
  if (other && other[1] !== "kaamivo") {
    const args = JSON.stringify(input, null, 1);
    return `${other[2]}\n${args.length > 500 ? `${args.slice(0, 500)}…` : args}`;
  }
  if (short === "computer_screenshot") return "Take a screenshot of the screen";
  if (short === "apps_connected") return "See which apps are connected";
  if (short === "apps_tools")
    return `Look up what ${String(input.app ?? "the app")} can do`;
  if (short === "apps_run") {
    const args = JSON.stringify(input.arguments ?? {}, null, 1);
    return `${String(input.tool ?? "")}\n${args.length > 500 ? `${args.slice(0, 500)}…` : args}`;
  }
  if (short === "vault_list")
    return "See the names of your saved logins and secrets (no passwords)";
  if (short === "vault_type")
    return `Type the saved ${String(input.field ?? "password")} for "${String(input.name ?? "")}" (hidden)`;
  if (short === "computer_click")
    return `${input.double ? "Double-click" : input.button === "right" ? "Right-click" : "Click"} at (${n("x")}, ${n("y")})`;
  if (short === "computer_type")
    return `Type: ${String(input.text ?? "").slice(0, 400)}`;
  if (short === "computer_key") return `Press ${String(input.keys ?? "")}`;
  if (short === "computer_scroll")
    return `Scroll ${input.direction === "up" ? "up" : "down"} at (${n("x")}, ${n("y")})`;
  const pick = (...keys: string[]) => {
    for (const k of keys)
      if (typeof input[k] === "string") return input[k] as string;
    return "";
  };
  const text =
    pick("command") ||
    pick("file_path", "path", "notebook_path") ||
    pick("url", "pattern", "query") ||
    JSON.stringify(input);
  return `${text}`.slice(0, 600) || tool;
}

/** Short label for the card's tool chip. */
export function toolLabel(tool: string): string {
  const short = tool.replace(/^mcp__kaamivo__/, "");
  const labels: Record<string, string> = {
    computer_screenshot: "Screen",
    computer_click: "Mouse",
    computer_scroll: "Mouse",
    computer_type: "Keyboard",
    computer_key: "Keyboard",
    vault_list: "Vault",
    vault_type: "Vault",
    apps_connected: "Apps",
    apps_tools: "Apps",
    apps_run: "Apps",
  };
  const other = /^mcp__(.+?)__/.exec(tool);
  if (!labels[short] && other && other[1] !== "kaamivo")
    return `MCP · ${other[1]}`;
  return labels[short] ?? tool;
}

type Pending = {
  requestId: string;
  /** a Vault entry this approval lets the agent type once */
  vaultName?: string;
  /** an app tool this approval lets the agent run once */
  appTool?: string;
  /** who asked, and the "Always allow" rule this step falls under */
  agentId?: string;
  rule?: AlwaysRule;
  resolve: (allow: boolean) => void;
  timer: ReturnType<typeof setTimeout>;
};

export function createApprovals({
  emit,
  dir,
  nodePath,
  vault,
  apps,
  rules,
  timeoutMs = 5 * 60_000,
}: {
  emit: (event: StreamEvent) => void;
  /** where the MCP script and per-reply configs are written */
  dir: string;
  /** a Node binary for the script (Electron with ELECTRON_RUN_AS_NODE) */
  nodePath: string;
  /** saved logins and secrets agents may type (never read) */
  vault?: Pick<Vault, "list" | "reveal">;
  /** connected apps (Composio) agents may use */
  apps?: {
    connected(): Promise<string[]>;
    tools(app: string): Promise<AppTool[]>;
    run(tool: string, args: Record<string, unknown>): Promise<unknown>;
  };
  /** "Always allow" choices the user made, per agent */
  rules?: ApprovalRules;
  timeoutMs?: number;
}) {
  const runs = new Map<string, string>(); // token -> requestId
  const workspaces = new Map<string, string>(); // requestId -> its task folder
  const agentOf = new Map<string, string>(); // requestId -> the agent replying
  const allowAll = new Set<string>(); // requestIds the user allowed everything for
  const fullAccess = new Set<string>(); // agents set to act without asking
  const appsOff = new Map<string, string[]>(); // requestId -> apps it may not use
  const pending = new Map<string, Pending>(); // approval id -> waiter
  // app tools the user allowed, per reply: each grant runs once
  const appGrants = new Map<string, Set<string>>();
  // Vault entries the user allowed, per reply: each grant types once
  const grants = new Map<string, Set<string>>();
  let server: Server | null = null;
  let port = 0;
  mkdirSync(dir, { recursive: true });
  const script = join(dir, "kaamivo-approve-mcp.cjs");
  writeFileSync(script, APPROVE_SCRIPT, "utf8");

  const settle = (
    id: string,
    allow: boolean,
    all: boolean | "always" = false,
  ) => {
    const p = pending.get(id);
    if (!p) return;
    if (allow && all === true) allowAll.add(p.requestId);
    if (allow && all === "always" && p.rule && p.agentId)
      rules?.add(p.agentId, p.rule);
    if (allow && p.appTool) {
      const set = appGrants.get(p.requestId) ?? new Set<string>();
      set.add(p.appTool);
      appGrants.set(p.requestId, set);
    }
    if (allow && p.vaultName) {
      const set = grants.get(p.requestId) ?? new Set<string>();
      set.add(p.vaultName);
      grants.set(p.requestId, set);
    }
    pending.delete(id);
    clearTimeout(p.timer);
    emit({ requestId: p.requestId, type: "approval-done", id });
    p.resolve(allow);
  };

  function handleApps(
    req: import("node:http").IncomingMessage,
    res: import("node:http").ServerResponse,
    requestId: string,
  ) {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 200_000) req.destroy();
    });
    req.on("end", async () => {
      const reply = (body: object) => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      };
      let body: {
        action?: unknown;
        app?: unknown;
        search?: unknown;
        tool?: unknown;
        arguments?: unknown;
      } = {};
      try {
        body = JSON.parse(raw);
      } catch {
        // handled as an unknown action
      }
      if (!apps) return reply({ error: "Connected apps aren't available." });
      try {
        const off = (appsOff.get(requestId) ?? []).map((n) => n.toLowerCase());
        const blocked = (name: string) => off.includes(name.toLowerCase());
        if (body.action === "connected")
          return reply({
            apps: (await apps.connected()).filter((n) => !blocked(n)),
          });
        if (typeof body.app === "string" && blocked(body.app))
          return reply({ error: "This agent isn't allowed to use that app." });
        if (body.action === "tools" && typeof body.app === "string") {
          const words = String(body.search ?? "")
            .toLowerCase()
            .split(/\s+/)
            .filter(Boolean);
          const all = await apps.tools(body.app);
          const hit = (t: AppTool) =>
            words.every((w) =>
              `${t.slug} ${t.name} ${t.description}`.toLowerCase().includes(w),
            );
          const shown = words.length ? all.filter(hit) : all;
          return reply({
            tools: shown.map((t) =>
              // with no search, a short list; with one, the full schemas
              words.length
                ? t
                : { slug: t.slug, description: t.description.slice(0, 160) },
            ),
          });
        }
        if (body.action === "run" && typeof body.tool === "string") {
          const key = body.tool.trim().toUpperCase();
          if (
            (appsOff.get(requestId) ?? []).some((n) =>
              key.startsWith(`${appSlug(n).toUpperCase()}_`),
            )
          )
            return reply({
              error: "This agent isn't allowed to use that app.",
            });
          const granted = appGrants.get(requestId);
          const agent = agentOf.get(requestId);
          if (
            !allowAll.has(requestId) &&
            !granted?.has(key) &&
            !(agent && rules?.has(agent, `app:${key}`))
          )
            return reply({ error: "The user hasn't allowed running this." });
          granted?.delete(key);
          const args =
            body.arguments && typeof body.arguments === "object"
              ? (body.arguments as Record<string, unknown>)
              : {};
          return reply({ result: await apps.run(key, args) });
        }
        return reply({ error: "Unknown request." });
      } catch (err) {
        return reply({ error: (err as Error).message });
      }
    });
  }

  function handleVault(
    req: import("node:http").IncomingMessage,
    res: import("node:http").ServerResponse,
    requestId: string,
  ) {
    let raw = "";
    req.on("data", (c) => {
      raw += c;
      if (raw.length > 10_000) req.destroy();
    });
    req.on("end", () => {
      const reply = (body: object) => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      };
      let body: { action?: unknown; name?: unknown; field?: unknown } = {};
      try {
        body = JSON.parse(raw);
      } catch {
        // handled as an unknown action
      }
      if (!vault) return reply({ error: "The Vault isn't available." });
      if (body.action === "list")
        return reply({
          items: vault.list().map(({ name, kind, username, site }) => ({
            name,
            kind,
            username,
            site,
          })),
        });
      if (body.action === "type" && typeof body.name === "string") {
        const key = body.name.trim().toLowerCase();
        const granted = grants.get(requestId);
        if (!allowAll.has(requestId) && !granted?.has(key))
          return reply({ error: "The user hasn't allowed typing this." });
        granted?.delete(key);
        const found = vault.reveal(body.name);
        if (!found)
          return reply({
            error: `Nothing called "${body.name}" in the Vault.`,
          });
        const value =
          body.field === "username"
            ? (found.item.username ?? "")
            : found.secret;
        if (!value) return reply({ error: "That entry has no such field." });
        return reply({ value });
      }
      return reply({ error: "Unknown Vault request." });
    });
  }

  async function start() {
    if (server) return;
    server = createServer((req, res) => {
      const token = req.headers["x-kaamivo-token"];
      const requestId = typeof token === "string" ? runs.get(token) : undefined;
      if (req.method === "POST" && req.url === "/apps" && requestId) {
        handleApps(req, res, requestId);
        return;
      }
      if (req.method === "POST" && req.url === "/vault" && requestId) {
        handleVault(req, res, requestId);
        return;
      }
      if (req.method !== "POST" || req.url !== "/approve" || !requestId) {
        res.writeHead(403).end();
        return;
      }
      let raw = "";
      req.on("data", (c) => {
        raw += c;
        if (raw.length > 200_000) req.destroy();
      });
      req.on("end", () => {
        let body: { tool_name?: unknown; input?: unknown } = {};
        try {
          body = JSON.parse(raw);
        } catch {
          // fall through: an empty request is denied below
        }
        const tool = typeof body.tool_name === "string" ? body.tool_name : "";
        const input =
          body.input && typeof body.input === "object"
            ? (body.input as Record<string, unknown>)
            : {};
        if (!tool) {
          res.writeHead(200, { "content-type": "application/json" });
          res.end('{"allow":false}');
          return;
        }
        const shortTool = tool.replace(/^mcp__kaamivo__/, "");
        // looking up what is connected and what an app can do is harmless;
        // so is work that stays inside the agent's own task folder
        const workspace = workspaces.get(requestId);
        const agentId = agentOf.get(requestId);
        const rule = agentId ? ruleFor(tool, input, workspace) : null;
        if (
          allowAll.has(requestId) ||
          (rule && agentId && rules?.has(agentId, rule.key)) ||
          // Full access: anything "Always allow" could cover runs without a
          // card; deleting, installing and passwords still ask
          (rule && fullAccess.has(requestId)) ||
          shortTool === "apps_connected" ||
          shortTool === "apps_tools" ||
          (workspace && workspaceSafe(shortTool, input, workspace))
        ) {
          res.writeHead(200, { "content-type": "application/json" });
          res.end('{"allow":true}');
          return;
        }
        const approval: Approval = {
          id: randomUUID(),
          tool: toolLabel(tool),
          detail: describe(tool, input),
          summary: summarize(tool, input),
          ...(rule && rules ? { always: rule.label } : {}),
        };
        const short = tool.replace(/^mcp__kaamivo__/, "");
        const decided = new Promise<boolean>((resolve) => {
          pending.set(approval.id, {
            requestId,
            ...(rule && agentId ? { rule, agentId } : {}),
            ...(short === "vault_type" && typeof input.name === "string"
              ? { vaultName: input.name.trim().toLowerCase() }
              : {}),
            ...(short === "apps_run" && typeof input.tool === "string"
              ? { appTool: input.tool.trim().toUpperCase() }
              : {}),
            resolve,
            timer: setTimeout(() => settle(approval.id, false), timeoutMs),
          });
        });
        emit({ requestId, type: "approval", approval });
        void decided.then((allow) => {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ allow }));
        });
      });
    });
    await new Promise<void>((resolve) =>
      server!.listen(0, "127.0.0.1", () => resolve()),
    );
    port = (server.address() as AddressInfo).port;
  }

  return {
    /** Set up one reply's approvals; returns the --mcp-config file to use. */
    async forRun(
      requestId: string,
      {
        desktop = true,
        servers = {},
        workspace,
        agentId,
        full = false,
        appsOff: off = [],
      }: {
        desktop?: boolean;
        /** the agent acts without asking (its "Before it acts" setting) */
        full?: boolean;
        /** connected apps this agent may not use */
        appsOff?: string[];
        /** the agent replying, for its "Always allow" rules */
        agentId?: string;
        servers?: Record<string, unknown>;
        /** the agent's own folder: safe work there needs no card */
        workspace?: string;
      } = {},
    ) {
      await start();
      if (workspace) workspaces.set(requestId, workspace);
      if (agentId) agentOf.set(requestId, agentId);
      if (full) fullAccess.add(requestId);
      if (off.length) appsOff.set(requestId, off);
      const token = randomBytes(24).toString("hex");
      runs.set(token, requestId);
      const config = join(dir, `mcp-${token.slice(0, 12)}.json`);
      writeFileSync(
        config,
        JSON.stringify({
          mcpServers: {
            ...servers,
            kaamivo: {
              command: nodePath,
              args: [script],
              env: {
                ELECTRON_RUN_AS_NODE: "1",
                KAAMIVO_APPROVAL_URL: `http://127.0.0.1:${port}/approve`,
                KAAMIVO_APPROVAL_TOKEN: token,
                KAAMIVO_DESKTOP: desktop ? "1" : "0",
              },
            },
          },
        }),
        "utf8",
      );
      return {
        config,
        /** deny anything still waiting and forget this reply */
        done() {
          runs.delete(token);
          workspaces.delete(requestId);
          agentOf.delete(requestId);
          allowAll.delete(requestId);
          fullAccess.delete(requestId);
          appsOff.delete(requestId);
          grants.delete(requestId);
          appGrants.delete(requestId);
          for (const [id, p] of pending)
            if (p.requestId === requestId) settle(id, false);
          rmSync(config, { force: true });
        },
      };
    },
    decide: settle,
    close() {
      for (const id of [...pending.keys()]) settle(id, false);
      server?.close();
      server = null;
    },
  };
}

export type Approvals = ReturnType<typeof createApprovals>;
