import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  safeStorage,
  shell,
  powerSaveBlocker,
  type IpcMainInvokeEvent,
} from "electron";
import {
  noKeyNeeded,
  providerById,
  providers,
  setLiveModels,
  type ModelChoice,
  type ProviderId,
} from "@shared/models";
import {
  REACTIONS,
  type ClaudeUsage,
  type Settings,
  type StreamEvent,
} from "@shared/types";
import type { Agent } from "@shared/agents";
import { createAgentStore } from "./agents";
import { createAuth } from "./auth";
import { createChat } from "./chat";
import { streamReply, type ReplyRequest } from "./providers";
import { createApprovals, type Approvals } from "./approvals";
import { createApprovalRules, rulesFile } from "./approvalRules";
import { serverHints } from "./mcpHints";
import {
  claudeCodeStatus,
  claudeCodeUsage,
  streamClaudeCode,
} from "./claudeCode";
import { loginWithOpenRouter } from "./providerLogin";
import { createSecrets } from "./secrets";
import { createVault } from "./vault";
import { createAutomations } from "./automations";
import { createMemory } from "./memory";
import { createVoice } from "./voice";
import { createUsage } from "./usage";
import { createGroups } from "./groups";
import { pickedFile, safeFile } from "./files";
import { createMcpServers } from "./mcpServers";
import { createConnections } from "./connections";
import { connectGoogle, GOOGLE_APPS, revokeGoogle } from "./googleAuth";
import {
  accountStatus,
  openSetupTerminal,
  streamAccountCli,
  type AccountInfo,
} from "./accounts";
import { createComposio, toolkitSlug } from "./composio";
import { createBrokerClient } from "./brokerClient";
import { APP_NAMES } from "@shared/apps";
import { createStore } from "./store";

// In development and tests the AI providers can be pointed at a local fake
// server; installed builds always talk to the real services.
const baseUrlFor = (provider: ProviderId) =>
  app.isPackaged
    ? undefined
    : process.env[`KAAMIVO_${provider.toUpperCase()}_URL`];

/** Claude Code for "your account" providers; the HTTP APIs for the rest. */
let approvals: Approvals | null = null;
/** latest Claude plan usage, saved so it survives a restart */
let usageFile = "";
let claudeUsage: ClaudeUsage | null = null;
const noteUsage = (usage: Omit<ClaudeUsage, "checkedAt">) => {
  claudeUsage = { ...usage, checkedAt: new Date().toISOString() };
  if (usageFile)
    try {
      writeFileSync(usageFile, JSON.stringify(claudeUsage), "utf8");
    } catch {
      // not worth failing a reply over
    }
};
/** the user's enabled MCP servers, as Claude Code config (set up when ready) */
let userServers: () => Record<string, unknown> = () => ({});

/** one of the user's agents, by id (set up once the store is ready) */
let agentById: (id?: string) => Agent | undefined = () => undefined;

/** names of the apps this person connected (set up once the app is ready) */
let connectedApps: () => Promise<string[]> = async () => [];

async function replyVia(req: ReplyRequest) {
  if (providerById(req.provider)?.api !== "cli") return streamReply(req);
  // ChatGPT plan (Codex) and Google account (Gemini CLI): text replies
  if (req.provider === "codex" || req.provider === "geminicli")
    return streamAccountCli({ ...req, provider: req.provider });
  const me = agentById(req.agentId);
  // apps and MCP servers switched off for this agent (Access → Apps)
  const off = new Set((me?.appsOff ?? []).map((n) => n.toLowerCase()));
  const apps = (await connectedApps().catch(() => [] as string[])).filter(
    (n) => !off.has(n.toLowerCase()),
  );
  const servers = Object.fromEntries(
    Object.entries(userServers()).filter(([n]) => !off.has(n.toLowerCase())),
  );
  const serverNames = Object.keys(servers);
  if (
    (!req.computer && !apps.length && !serverNames.length && !req.workspace) ||
    !req.requestId ||
    !approvals
  )
    return streamClaudeCode({ ...req, onUsage: noteUsage });
  const run = await approvals.forRun(req.requestId, {
    desktop: !!req.computer,
    servers,
    workspace: req.workspace,
    agentId: req.agentId,
    full: me?.approval === "full",
    appsOff: me?.appsOff ?? [],
  });
  const withServers = serverNames.length
    ? `${req.system}\n\nThe user added these MCP servers, whose tools you can use (the user approves each call): ${serverNames.join(", ")}.${serverHints(servers)}`
    : req.system;
  const system = apps.length
    ? `${withServers}

The user connected these apps to Kaamivo: ${apps.join(", ")}. Work with them directly through your tools, inside this chat: call apps_tools (with a search word like "event") to find the right tool and its arguments, then apps_run to do it. Never open these apps in a browser or use the mouse and keyboard for them. Use the user's local time zone and today's date for times like "today 9 pm" or "tomorrow"; if a detail you need is missing, ask briefly. After apps_run, say plainly what was done (e.g. the event title and time).`
    : withServers;
  try {
    return await streamClaudeCode({
      ...req,
      system,
      mcpConfig: run.config,
      onUsage: noteUsage,
    });
  } finally {
    run.done();
  }
}

if (!app.requestSingleInstanceLock()) app.quit();

let win: BrowserWindow | null = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: "Kaamivo",
    backgroundColor: "#0f0f10",
    icon: join(__dirname, "../../resources/icon.png"),
    titleBarStyle: "hidden",
    titleBarOverlay: { color: "#0f0f10", symbolColor: "#c9ccd3", height: 32 },
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  win.once("ready-to-show", () => win?.show());

  // The window only ever shows the app itself: links open in the browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) void shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (url !== win?.webContents.getURL()) event.preventDefault();
  });

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL)
    void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void win.loadFile(join(__dirname, "../renderer/index.html"));
}

const isProvider = (id: unknown): id is ProviderId =>
  typeof id === "string" && !!providerById(id);
const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;

/** files the user picked with Attach files, the only ones that can be sent */
const picked = new Set<string>();
const MAX_ATTACHMENTS = 10;

/** Only accept calls from our own window. */
function fromApp(event: IpcMainInvokeEvent) {
  if (!win || event.sender !== win.webContents)
    throw new Error("Unknown sender");
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  // Automated tests on Linux have no keyring. Never applies to installed builds.
  if (
    !app.isPackaged &&
    process.platform === "linux" &&
    process.env.KAAMIVO_E2E === "1"
  )
    safeStorage.setUsePlainTextEncryption(true);
  const dataDir = app.getPath("userData");
  const store = createStore(dataDir);
  const secrets = createSecrets(dataDir, safeStorage);
  const auth = createAuth({ dir: dataDir, store });
  const agentStore = createAgentStore(dataDir);
  agentById = (id) => (id ? agentStore.get(id) : undefined);
  const isAgent = (id: unknown): id is string => !!agentStore.get(id);
  const emit = (event: StreamEvent) => {
    if (win && !win.isDestroyed()) win.webContents.send("chat:event", event);
  };
  usageFile = join(dataDir, "claude-usage.json");
  try {
    claudeUsage = JSON.parse(readFileSync(usageFile, "utf8"));
  } catch {
    claudeUsage = null;
  }
  ipcMain.handle("keys:usage", (e) => (fromApp(e), claudeUsage));
  // fresh numbers from Claude Code's free /usage report (one at a time)
  let refreshing: Promise<ClaudeUsage | null> | null = null;
  ipcMain.handle("keys:usage-refresh", (e) => {
    fromApp(e);
    refreshing ??= claudeCodeUsage()
      .then((usage) => {
        if (usage) noteUsage(usage);
        return claudeUsage;
      })
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  });
  // ---- connected apps (Google Calendar, ...) ----
  const googleClient = {
    clientId:
      import.meta.env.MAIN_VITE_GOOGLE_CLIENT_ID ??
      process.env.KAAMIVO_GOOGLE_CLIENT_ID ??
      "",
    clientSecret:
      import.meta.env.MAIN_VITE_GOOGLE_CLIENT_SECRET ??
      process.env.KAAMIVO_GOOGLE_CLIENT_SECRET,
  };
  const connections = createConnections(dataDir, safeStorage);
  // Connected apps: the owner's own Composio key wins (Settings → AI →
  // Other services); otherwise Kaamivo's broker, which holds the key for
  // everyone (MAIN_VITE_KAAMIVO_BROKER_URL), like MausBot.
  const ownKey = createComposio({
    apiKey: () => connections.serviceKey("composio"),
    userId: () => connections.userId(),
  });
  const broker = createBrokerClient({
    url:
      import.meta.env.MAIN_VITE_KAAMIVO_BROKER_URL ??
      process.env.KAAMIVO_BROKER_URL ??
      "",
    token: () => connections.serviceKey("broker-token"),
    saveToken: (t) => connections.setServiceKey("broker-token", t),
  });
  const pick = () => (ownKey.ready() ? ownKey : broker);
  const composio = {
    ready: () => ownKey.ready() || broker.ready(),
    connectedSlugs: () => pick().connectedSlugs(),
    connect: (...args: Parameters<typeof ownKey.connect>) =>
      pick().connect(...args),
    disconnect: (app: string) => pick().disconnect(app),
    listTools: (app: string) => pick().listTools(app),
    execute: (tool: string, args: Record<string, unknown>) =>
      pick().execute(tool, args),
  };
  // apps the window may connect, and which are connected (Composio + Google)
  const appsStatus = async () => {
    const connected = { ...connections.status() };
    if (composio.ready()) {
      try {
        const slugs = await composio.connectedSlugs();
        for (const name of APP_NAMES)
          if (slugs.has(toolkitSlug(name)) && !connected[name])
            connected[name] = { email: "", connectedAt: "" };
      } catch {
        // offline or a bad key: show what we know locally
      }
    }
    return {
      connected,
      available: composio.ready() ? APP_NAMES : Object.keys(GOOGLE_APPS),
      googleReady: !!googleClient.clientId,
      composioReady: composio.ready(),
      connectVia: ownKey.ready()
        ? ("own-key" as const)
        : broker.ready()
          ? ("broker" as const)
          : null,
    };
  };
  let connecting: AbortController | null = null;
  ipcMain.handle("apps:status", (e) => (fromApp(e), appsStatus()));
  ipcMain.handle("apps:connect", async (e, app: unknown) => {
    fromApp(e);
    if (typeof app !== "string" || !APP_NAMES.includes(app))
      throw new Error("Unknown app");
    if (composio.ready()) {
      connecting?.abort();
      const run = new AbortController();
      connecting = run;
      try {
        await composio.connect(app, (url) => shell.openExternal(url), {
          signal: run.signal,
        });
        return appsStatus();
      } finally {
        if (connecting === run) connecting = null;
      }
    }
    const scopes = GOOGLE_APPS[app];
    if (!scopes)
      throw new Error(
        "Add a Composio key in Settings → AI → Other services to connect this app.",
      );
    if (!googleClient.clientId)
      throw new Error(
        "Google sign-in isn't set up in this build of Kaamivo yet.",
      );
    connecting?.abort();
    const current = new AbortController();
    connecting = current;
    try {
      const tokens = await connectGoogle({
        client: googleClient,
        scopes,
        openUrl: (url) => shell.openExternal(url),
        signal: current.signal,
      });
      connections.save(app as string, {
        email: tokens.email,
        scopes: tokens.scopes,
        token: tokens.refreshToken,
      });
      return appsStatus();
    } finally {
      if (connecting === current) connecting = null;
    }
  });
  ipcMain.handle("apps:connect-cancel", (e) => {
    fromApp(e);
    connecting?.abort();
    connecting = null;
  });
  ipcMain.handle("apps:disconnect", async (e, app: unknown) => {
    fromApp(e);
    if (typeof app !== "string") throw new Error("Invalid app");
    const token = connections.token(app);
    connections.remove(app);
    if (token) await revokeGoogle(token);
    if (composio.ready()) await composio.disconnect(app);
    return appsStatus();
  });
  ipcMain.handle("apps:composio-key", (e, key: unknown) => {
    fromApp(e);
    if (key === null) connections.removeServiceKey("composio");
    else if (typeof key === "string")
      connections.setServiceKey("composio", key);
    return appsStatus();
  });

  const mcpServers = createMcpServers(dataDir, safeStorage);
  userServers = () => mcpServers.claudeConfig();
  ipcMain.handle("mcp:list", (e) => (fromApp(e), mcpServers.list()));
  ipcMain.handle("mcp:add", (e, server: unknown) => {
    fromApp(e);
    mcpServers.add(server as Parameters<typeof mcpServers.add>[0]);
    return mcpServers.list();
  });
  ipcMain.handle("mcp:enabled", (e, id: unknown, enabled: unknown) => {
    fromApp(e);
    if (typeof id === "string") mcpServers.setEnabled(id, enabled === true);
    return mcpServers.list();
  });
  ipcMain.handle("mcp:remove", (e, id: unknown) => {
    fromApp(e);
    if (typeof id === "string") mcpServers.remove(id);
    return mcpServers.list();
  });

  const vault = createVault(dataDir, safeStorage);
  ipcMain.handle("vault:list", (e) => (fromApp(e), vault.list()));
  ipcMain.handle("vault:add", (e, item: unknown) => {
    fromApp(e);
    vault.add(item as Parameters<typeof vault.add>[0]);
    return vault.list();
  });
  ipcMain.handle("vault:add-env", (e, text: unknown) => {
    fromApp(e);
    vault.addEnv(typeof text === "string" ? text.slice(0, 100_000) : "");
    return vault.list();
  });
  ipcMain.handle("vault:remove", (e, id: unknown) => {
    fromApp(e);
    if (typeof id === "string") vault.remove(id);
    return vault.list();
  });
  // which apps are connected, refreshed at most once a minute
  let appsCache: { at: number; names: string[] } | null = null;
  connectedApps = async () => {
    if (!composio.ready()) return [];
    if (appsCache && Date.now() - appsCache.at < 60_000) return appsCache.names;
    const slugs = await composio.connectedSlugs();
    const names = APP_NAMES.filter((n) => slugs.has(toolkitSlug(n)));
    appsCache = { at: Date.now(), names };
    return names;
  };
  const approvalRules = createApprovalRules(rulesFile(dataDir));
  ipcMain.handle("chat:alwaysAllowed", (e, agent: unknown) => {
    fromApp(e);
    return typeof agent === "string" ? approvalRules.list(agent) : [];
  });
  ipcMain.handle("chat:forgetAllowed", (e, agent: unknown, key: unknown) => {
    fromApp(e);
    if (typeof agent === "string")
      approvalRules.remove(agent, typeof key === "string" ? key : undefined);
  });
  approvals = createApprovals({
    rules: approvalRules,
    vault,
    apps: {
      connected: () => connectedApps(),
      tools: (app) => composio.listTools(app),
      async run(tool, args) {
        const result = await composio.execute(tool, args);
        if (result.successful === false || result.error)
          throw new Error(String(result.error ?? "The app returned an error."));
        return result.data;
      },
    },
    emit,
    dir: join(dataDir, "computer-use"),
    nodePath: process.execPath,
  });
  ipcMain.handle(
    "chat:approve",
    (e, id: unknown, allow: unknown, all: unknown) => {
      fromApp(e);
      if (typeof id === "string")
        approvals?.decide(
          id,
          allow === true,
          all === "always" ? "always" : all === true,
        );
    },
  );
  app.on("before-quit", () => approvals?.close());
  const memory = createMemory(dataDir);
  const usage = createUsage(dataDir, () => store.allHistory());
  ipcMain.handle("usage:summary", (e, sinceDays: unknown) => {
    fromApp(e);
    const days =
      typeof sinceDays === "number" && sinceDays >= 1 && sinceDays <= 3650
        ? Math.round(sinceDays)
        : undefined;
    return usage.summary(agentStore.list(), days);
  });
  const chat = createChat({
    memory,
    usage,
    store,
    agents: agentStore,
    secrets,
    stream: replyVia,
    emit,
    baseUrlFor,
  });

  // A new agent uses the default model. If that needs an API key the person
  // never added (they signed in with their Claude account instead), switch the
  // default to something that works, so new agents don't just show an error.
  const ensureDefaultModel = async () => {
    const current = store.getSettings().defaultModel;
    const ready = await keyStatus();
    if (ready[current.provider]) return;
    const cc = providerById("claudecode");
    if (cc && ready.claudecode) {
      const model = cc.models.includes(current.model)
        ? current.model
        : cc.models[0];
      store.updateSettings({ defaultModel: { provider: "claudecode", model } });
      return;
    }
    const keyed = providers.find((p) => ready[p.id] && p.models.length);
    if (keyed)
      store.updateSettings({
        defaultModel: { provider: keyed.id, model: keyed.models[0] },
      });
  };

  ipcMain.handle("settings:get", async (e) => {
    fromApp(e);
    await ensureDefaultModel().catch(() => {});
    return store.getSettings();
  });
  ipcMain.handle("settings:update", (e, patch: Partial<Settings>) => {
    fromApp(e);
    const safe = { ...(patch ?? {}) };
    // signing in only happens through a verified code; the window may only sign out
    if ("account" in safe && safe.account !== null) delete safe.account;
    return store.updateSettings(safe);
  });

  ipcMain.handle("agents:list", (e) => (fromApp(e), agentStore.list()));
  /** chats, memory, Always allow rules and routines kept for an agent id */
  const forgetAgent = (id: string) => {
    store.clear(id);
    memory.clear(id);
    approvalRules.remove(id);
    usage.forget(id);
    for (const a of automations.list())
      if (a.agentId === id) automations.remove(a.id);
  };
  ipcMain.handle("agents:create", (e, input: unknown) => {
    fromApp(e);
    const agent = agentStore.create(
      input && typeof input === "object" ? (input as object) : {},
    );
    // a new agent starts clean, even if an old agent once had this id
    forgetAgent(agent.id);
    chat.greet(agent.id);
    groups.addToEveryone(agent.id);
    return agent;
  });
  ipcMain.handle("agents:update", (e, id: unknown, patch: unknown) => {
    fromApp(e);
    if (!isAgent(id)) throw new Error("That agent no longer exists.");
    return agentStore.update(
      id,
      patch && typeof patch === "object" ? (patch as object) : {},
    );
  });
  ipcMain.handle("agents:history", (e, id: unknown) => {
    fromApp(e);
    return isAgent(id) ? agentStore.history(id) : [];
  });
  ipcMain.handle("agents:undo", (e, id: unknown, changeId: unknown) => {
    fromApp(e);
    if (!isAgent(id) || typeof changeId !== "string")
      throw new Error("That change can't be undone any more.");
    return agentStore.undo(id, changeId);
  });
  ipcMain.handle("agents:prompt", (e, id: unknown) => {
    fromApp(e);
    return isAgent(id) ? chat.prompt(id) : "";
  });
  ipcMain.handle("agents:remove", (e, id: unknown) => {
    fromApp(e);
    if (!isAgent(id)) return agentStore.list();
    forgetAgent(id);
    groups.forgetAgent(id);
    return agentStore.remove(id);
  });

  ipcMain.handle("auth:request-code", (e, email: unknown) => {
    fromApp(e);
    return auth.requestCode(email);
  });
  ipcMain.handle("auth:verify-code", (e, email: unknown, code: unknown) => {
    fromApp(e);
    return auth.verifyCode(email, code);
  });

  // keys on this PC, plus "ready" for signed-in accounts (Claude, ChatGPT,
  // Google) and local servers with models (Ollama, LM Studio)
  const ACCOUNT_IDS: ProviderId[] = [
    "codex",
    "geminicli",
    "ollama",
    "lmstudio",
  ];
  const accounts = async () => {
    const [claude, ...rest] = await Promise.all([
      claudeCodeStatus(),
      ...ACCOUNT_IDS.map((id) => accountStatus(id)),
    ]);
    const out: Partial<Record<ProviderId, AccountInfo>> = {
      claudecode: claude,
    };
    ACCOUNT_IDS.forEach((id, i) => {
      const info = rest[i];
      if (!info) return;
      out[id] = info;
      // the chat side uses the models found on this PC
      if (info.models?.length) setLiveModels(id, info.models);
    });
    return out;
  };
  async function keyStatus() {
    const keys = secrets.status();
    const found = await accounts();
    const out = { ...keys };
    for (const [id, info] of Object.entries(found))
      out[id as ProviderId] = !!info?.signedIn || !!keys[id as ProviderId];
    return out;
  }
  ipcMain.handle("keys:status", async (e) => {
    fromApp(e);
    return keyStatus();
  });
  ipcMain.handle("keys:accounts", async (e) => {
    fromApp(e);
    return accounts();
  });
  ipcMain.handle("keys:set", (e, provider: unknown, key: unknown) => {
    fromApp(e);
    if (!isProvider(provider) || typeof key !== "string")
      throw new Error("Invalid key");
    secrets.set(provider, key);
    return keyStatus();
  });
  ipcMain.handle("keys:remove", (e, provider: unknown) => {
    fromApp(e);
    if (!isProvider(provider)) throw new Error("Invalid provider");
    secrets.remove(provider);
    return keyStatus();
  });
  // one browser sign-in at a time
  let login: AbortController | null = null;
  ipcMain.handle("keys:login", async (e, provider: unknown) => {
    fromApp(e);
    if (!isProvider(provider) || !providerById(provider)?.login)
      throw new Error(
        "This provider can't be signed in to. Add a key instead.",
      );
    login?.abort();
    const current = new AbortController();
    login = current;
    try {
      const key = await loginWithOpenRouter({
        openUrl: (url) => shell.openExternal(url),
        signal: current.signal,
      });
      secrets.set(provider, key);
      return keyStatus();
    } finally {
      if (login === current) login = null;
    }
  });
  ipcMain.handle("keys:terminal", (e, provider: unknown, step: unknown) => {
    fromApp(e);
    if (
      !isProvider(provider) ||
      !["install", "signIn", "start", "pull"].includes(step as string)
    )
      throw new Error("Invalid setup step");
    return openSetupTerminal(
      provider,
      step as "install" | "signIn" | "start" | "pull",
    );
  });
  ipcMain.handle("keys:login-cancel", (e) => {
    fromApp(e);
    login?.abort();
    login = null;
  });
  ipcMain.handle("keys:test", async (e, choice: ModelChoice) => {
    fromApp(e);
    if (!isProvider(choice?.provider) || !isText(choice?.model, 120))
      return { ok: false, error: "Pick a provider and a model first." };
    const apiKey =
      secrets.get(choice.provider) ??
      (noKeyNeeded(choice.provider) ? "local" : "");
    if (!apiKey) return { ok: false, error: "Add an API key first." };
    try {
      await replyVia({
        provider: choice.provider,
        model: choice.model.trim(),
        apiKey,
        system: "Reply with the single word: ready",
        turns: [{ role: "user", text: "Are you there?" }],
        maxTokens: 16,
        baseUrl: baseUrlFor(choice.provider),
        signal: AbortSignal.timeout(30_000),
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    }
  });

  ipcMain.handle("memory:list", (e, agent: unknown) => {
    fromApp(e);
    return isAgent(agent) ? memory.list(agent) : [];
  });
  ipcMain.handle("memory:add", (e, agent: unknown, text: unknown) => {
    fromApp(e);
    if (!isAgent(agent) || !isText(text, 300))
      throw new Error("Write something to remember (up to 300 characters).");
    return memory.add(agent, [text]).items;
  });
  ipcMain.handle("memory:remove", (e, agent: unknown, id: unknown) => {
    fromApp(e);
    return isAgent(agent) && typeof id === "string"
      ? memory.remove(agent, id)
      : [];
  });
  ipcMain.handle("memory:clear", (e, agent: unknown) => {
    fromApp(e);
    return isAgent(agent) ? memory.clear(agent) : [];
  });
  // Mic button, like OpenBot: a Whisper model is downloaded once, then
  // speech is turned into text on this PC
  const voice = createVoice(dataDir, (status) => {
    if (win && !win.isDestroyed())
      win.webContents.send("voice:progress", status);
  });
  ipcMain.handle("voice:status", (e) => (fromApp(e), voice.status()));
  ipcMain.handle("voice:prepare", (e) => (fromApp(e), voice.prepare()));
  ipcMain.handle("voice:transcribe", (e, samples: unknown) => {
    fromApp(e);
    if (!(samples instanceof Float32Array) || samples.length > 16000 * 600)
      throw new Error("That recording is too long (10 minutes at most).");
    return voice.transcribe(samples);
  });
  // team chats ("channels"): agents reply by job and hand over by themselves
  const groups = createGroups({
    dir: dataDir,
    agents: agentStore,
    secrets,
    store,
    stream: replyVia,
    emit,
    memory,
    usage,
  });
  const isGroup = (id: unknown): id is string =>
    typeof id === "string" && groups.list().some((g) => g.id === id);
  ipcMain.handle("groups:list", (e) => (fromApp(e), groups.list()));
  ipcMain.handle("groups:create", (e, input: unknown) => {
    fromApp(e);
    return groups.create(
      (input ?? {}) as { name?: unknown; members?: unknown },
    );
  });
  ipcMain.handle("groups:update", (e, id: unknown, patch: unknown) => {
    fromApp(e);
    if (!isGroup(id)) throw new Error("That channel no longer exists.");
    return groups.update(
      id,
      (patch ?? {}) as { name?: unknown; members?: unknown },
    );
  });
  ipcMain.handle("groups:remove", (e, id: unknown) => {
    fromApp(e);
    return isGroup(id) ? groups.remove(id) : groups.list();
  });
  ipcMain.handle("groups:threads", (e, id: unknown) => {
    fromApp(e);
    return isGroup(id) ? groups.threads(id) : [];
  });
  ipcMain.handle("groups:history", (e, id: unknown, threadId: unknown) => {
    fromApp(e);
    return isGroup(id) && typeof threadId === "string"
      ? groups.history(id, threadId)
      : [];
  });
  ipcMain.handle(
    "groups:update-thread",
    (e, id: unknown, threadId: unknown, patch: unknown) => {
      fromApp(e);
      if (!isGroup(id) || typeof threadId !== "string")
        throw new Error("That thread no longer exists.");
      return groups.updateThread(
        id,
        threadId,
        (patch ?? {}) as {
          title?: unknown;
          pinned?: unknown;
          archived?: unknown;
        },
      );
    },
  );
  ipcMain.handle(
    "groups:send",
    (e, id: unknown, text: unknown, threadId: unknown) => {
      fromApp(e);
      if (!isGroup(id) || !isText(text, 20_000))
        throw new Error("Invalid message");
      const sent = groups.send(
        id,
        text,
        typeof threadId === "string" ? threadId : undefined,
      );
      return { threadId: sent.threadId, userMessage: sent.userMessage };
    },
  );
  ipcMain.handle("groups:stop", (e, threadId: unknown) => {
    fromApp(e);
    if (typeof threadId === "string") groups.stop(threadId);
  });
  ipcMain.handle("chat:history", (e, agent: unknown) => {
    fromApp(e);
    if (!isAgent(agent)) return [];
    // an agent with an empty chat (older ones too) says hello first
    return store.history(agent).length
      ? store.history(agent)
      : chat.greet(agent);
  });
  ipcMain.handle(
    "chat:mark",
    (e, agent: unknown, messageId: unknown, patch: unknown) => {
      fromApp(e);
      if (!isAgent(agent) || typeof messageId !== "string")
        throw new Error("Invalid message");
      const p = (patch ?? {}) as { reaction?: unknown; pinned?: unknown };
      const next = store.history(agent).map((m) => {
        if (m.id !== messageId) return m;
        const out = { ...m };
        if ("reaction" in p) {
          if (
            typeof p.reaction === "string" &&
            (REACTIONS as readonly string[]).includes(p.reaction)
          )
            out.reaction = p.reaction;
          else delete out.reaction;
        }
        if ("pinned" in p) {
          if (p.pinned === true) out.pinned = true;
          else delete out.pinned;
        }
        return out;
      });
      store.saveHistory(agent, next);
      return next;
    },
  );
  ipcMain.handle("chat:clear", (e, agent: unknown) => {
    fromApp(e);
    if (isAgent(agent)) store.clear(agent);
  });
  ipcMain.handle(
    "chat:send",
    async (
      e,
      agent: unknown,
      text: unknown,
      from: unknown,
      options: unknown,
    ) => {
      fromApp(e);
      const opts =
        options && typeof options === "object"
          ? (options as Record<string, unknown>)
          : {};
      // only files the user picked in the file dialog can be attached
      const attachments = Array.isArray(opts.attachments)
        ? opts.attachments
            .filter((p): p is string => typeof p === "string" && picked.has(p))
            .slice(0, MAX_ATTACHMENTS)
        : [];
      if (
        !isAgent(agent) ||
        typeof text !== "string" ||
        text.length > 20_000 ||
        (!text.trim() && !attachments.length)
      )
        throw new Error("Invalid message");
      if (!agentStore.get(agent)?.model)
        await ensureDefaultModel().catch(() => {});
      const { requestId, userMessage } = chat.send(
        agent,
        text,
        isAgent(from) ? from : undefined,
        { attachments, untilDone: opts.untilDone === true },
      );
      return { requestId, userMessage };
    },
  );
  // ---- automations: tasks agents do on a schedule, while Kaamivo is open ----
  const automations = createAutomations(dataDir);
  automations.catchUp();
  const autoState = () => ({
    items: automations.list(),
    keepAwake: automations.keepAwake(),
  });
  let awakeId: number | null = null;
  const syncAwake = () => {
    const want =
      automations.keepAwake() && automations.list().some((a) => a.enabled);
    if (want && awakeId === null)
      awakeId = powerSaveBlocker.start("prevent-app-suspension");
    if (!want && awakeId !== null) {
      powerSaveBlocker.stop(awakeId);
      awakeId = null;
    }
  };
  syncAwake();
  const runAutomation = (id: string) => {
    const a = automations.list().find((x) => x.id === id);
    if (!a) return;
    if (!isAgent(a.agentId)) {
      automations.ran(a.id, "error", "The agent was deleted.");
      return;
    }
    if (chat.isBusy(a.agentId)) {
      automations.ran(a.id, "skipped", "The agent was busy.");
      return;
    }
    const { requestId, userMessage, done } = chat.send(
      a.agentId,
      `Schedule "${a.name}": ${a.prompt}`,
    );
    // let the window follow this reply like one it started itself
    emit({ requestId, type: "started", agent: a.agentId, userMessage });
    automations.ran(a.id, "ok");
    void done
      .then(() => {
        const history = store.history(a.agentId);
        const reply = history.at(-1);
        if (!reply || reply.role !== "assistant") return;
        // the account is at its limit: wait for the reset, or skip
        if (reply.error && /limit|usage|rate|quota/i.test(reply.text)) {
          if ((a.onLimit ?? "wait") === "wait") {
            automations.ran(
              a.id,
              "skipped",
              "Waiting for the limit to reset.",
              true,
            );
            automations.retryAt(a.id, new Date(Date.now() + 30 * 60_000));
          } else
            automations.ran(
              a.id,
              "error",
              "The account was at its limit.",
              true,
            );
          return;
        }
        if (reply.error) {
          automations.ran(a.id, "error", "The reply failed.", true);
          return;
        }
        // nothing to report: the agent answered [[no-update]], keep the chat quiet
        if (/\[\[no-update\]\]/i.test(reply.text)) {
          const ids = [userMessage.id, reply.id];
          store.saveHistory(
            a.agentId,
            history.filter((m) => !ids.includes(m.id)),
          );
          emit({ type: "removed", agent: a.agentId, ids });
        }
      })
      .catch(() => automations.ran(a.id, "error", "The reply failed.", true));
  };
  const tick = setInterval(() => {
    for (const a of automations.due()) runAutomation(a.id);
  }, 30_000);
  app.on("before-quit", () => clearInterval(tick));
  ipcMain.handle("automations:list", (e) => (fromApp(e), autoState()));
  ipcMain.handle("automations:add", (e, item: unknown) => {
    fromApp(e);
    automations.add(item as Parameters<typeof automations.add>[0]);
    syncAwake();
    return autoState();
  });
  ipcMain.handle("automations:update", (e, id: unknown, patch: unknown) => {
    fromApp(e);
    if (typeof id === "string")
      automations.update(
        id,
        (patch ?? {}) as Parameters<typeof automations.update>[1],
      );
    syncAwake();
    return autoState();
  });
  ipcMain.handle("automations:remove", (e, id: unknown) => {
    fromApp(e);
    if (typeof id === "string") automations.remove(id);
    syncAwake();
    return autoState();
  });
  ipcMain.handle("automations:run", (e, id: unknown) => {
    fromApp(e);
    if (typeof id === "string") runAutomation(id);
    return autoState();
  });
  ipcMain.handle("automations:keep-awake", (e, on: unknown) => {
    fromApp(e);
    automations.setKeepAwake(on === true);
    syncAwake();
    return autoState();
  });

  ipcMain.handle("chat:cancel", (e, requestId: unknown) => {
    fromApp(e);
    if (typeof requestId === "string") chat.cancel(requestId);
  });
  // files an agent made: shown as cards, opened with one click
  // Attach files: the Windows file picker; only what is picked here can be sent
  ipcMain.handle("files:pick", async (e) => {
    fromApp(e);
    if (!win) return [];
    const res = await dialog.showOpenDialog(win, {
      title: "Attach files",
      properties: ["openFile", "multiSelections"],
    });
    if (res.canceled) return [];
    const files = res.filePaths
      .slice(0, MAX_ATTACHMENTS)
      .map((p) => pickedFile(p))
      .filter((f): f is NonNullable<typeof f> => !!f);
    for (const f of files) picked.add(f.path);
    return files;
  });
  // Access → Working folder: the folder an agent works in
  ipcMain.handle("files:pickFolder", async (e) => {
    fromApp(e);
    if (!win) return null;
    const res = await dialog.showOpenDialog(win, {
      title: "Choose a working folder",
      properties: ["openDirectory", "createDirectory"],
    });
    return res.canceled ? null : (res.filePaths[0] ?? null);
  });
  ipcMain.handle("files:info", (e, paths: unknown) => {
    fromApp(e);
    if (!Array.isArray(paths)) return [];
    return paths
      .slice(0, 8)
      .map((p) => safeFile(p))
      .filter((f): f is NonNullable<typeof f> => !!f);
  });
  ipcMain.handle("files:open", async (e, path: unknown) => {
    fromApp(e);
    const f = safeFile(path);
    if (!f) throw new Error("That file can't be opened.");
    const error = await shell.openPath(f.path);
    if (error) throw new Error(error);
  });
  ipcMain.handle("files:reveal", (e, path: unknown) => {
    fromApp(e);
    const f = safeFile(path);
    if (f) shell.showItemInFolder(f.path);
  });
  ipcMain.handle("app:open-external", (e, url: unknown) => {
    fromApp(e);
    if (typeof url === "string" && /^https:\/\/[^\s]+$/.test(url))
      return shell.openExternal(url);
  });

  createWindow();
});

app.on("second-instance", () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.on("window-all-closed", () => app.quit());
