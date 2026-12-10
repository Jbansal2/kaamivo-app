import type { Agent, AgentId, NewAgent } from "./agents";
import type { ModelChoice, ProviderId } from "./models";

export type Handoff = {
  to: AgentId;
  note: string;
  status: "pending" | "approved" | "declined";
};

/** Messages, replies and tokens over some stretch of time. */
export type UsageCounts = {
  messages: number;
  replies: number;
  inputTokens: number;
  outputTokens: number;
  /** how many of the tokens were estimated (the service didn't report them) */
  estimatedTokens: number;
};

export type UsageSummary = {
  streak: { current: number; longest: number; activeToday: boolean };
  activeDays: number;
  /** "YYYY-MM-DD" of the first day with any activity */
  firstDay: string | null;
  total: UsageCounts;
  agents: (UsageCounts & { id: AgentId; name: string; lastDay: string })[];
  /** "YYYY-MM-DD" -> messages + replies that day */
  activity: Record<string, number>;
};

/** A team chat ("channel"): agents that work together and hand over. */
export type Group = {
  id: string;
  name: string;
  members: AgentId[];
  createdAt: string;
  /** the built-in "Everyone" channel: every agent, can't be deleted */
  everyone?: boolean;
};

/** A conversation inside a channel, started by one of your messages. */
export type Thread = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  pinned?: boolean;
  archived?: boolean;
  messages: ChatMessage[];
};

/** A thread as the channel lists it: "1 reply · Last reply just now". */
export type ThreadSummary = Omit<Thread, "messages"> & {
  firstText: string;
  replies: number;
  lastReplyAt: string | null;
  /** agents who replied, in order */
  repliers: AgentId[];
};

/** The voice-typing model on this PC. */
export type VoiceStatus = {
  ready: boolean;
  downloading: boolean;
  /** 0–100 */
  progress: number;
};

/** One thing an agent remembers long-term. Only that agent sees it. */
export type MemoryItem = { id: string; text: string; at: string };

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string; // ISO time
  /** set when a teammate handed this message over */
  from?: AgentId;
  /** model that wrote an assistant message */
  model?: ModelChoice;
  handoff?: Handoff;
  error?: boolean;
  /** the user's emoji reaction, one of REACTIONS */
  reaction?: string;
  /** pinned by the user */
  pinned?: boolean;
  /** what the agent did on the way to this reply */
  steps?: string[];
  /** in a team chat: which agent wrote this reply */
  speaker?: AgentId;
  /** how long the reply took, start to finish */
  durationMs?: number;
  /** facts the agent saved to its memory with this reply */
  remembered?: string[];
  /** files the user attached (copies in the agent's task folder) */
  attachments?: string[];
  /** sent with "Work until done" on */
  untilDone?: boolean;
};

/** Extras the user can send with a message. */
export type SendOptions = {
  /** files picked with Attach files (paths from files.pick) */
  attachments?: string[];
  /** keep working until the whole task is finished */
  untilDone?: boolean;
};

/** Emoji the user can react to a message with. */
export const REACTIONS = ["👍", "👎", "❤️", "😄", "🎉", "👀"] as const;

/** Who is signed in to the app. Stored on this PC only, for now. */
export type Account = { name: string; email: string };

export type Settings = {
  /** model used by agents without their own choice */
  defaultModel: ModelChoice;
  onboarded: boolean;
  /** null until someone signs in */
  account: Account | null;
};

export type KeyStatus = Record<ProviderId, boolean>;

/** Apps the user connected in the Marketplace, by app name. */
export type AppsStatus = {
  connected: Record<string, { email: string; connectedAt: string }>;
  /** apps that can be connected in this build */
  available: string[];
  /** false when this build has no Google sign-in set up yet */
  googleReady: boolean;
  /** any app can be connected (own Composio key or Kaamivo's broker) */
  composioReady: boolean;
  /** which one runs Connect: the owner's own key, Kaamivo's broker, or none */
  connectVia: "own-key" | "broker" | null;
};

/** An MCP server the user added. Tokens/env values stay in the main process. */
export type McpServer = {
  id: string;
  /** short key, also what agents see (mcp__<name>__tool) */
  name: string;
  kind: "http" | "stdio";
  url?: string;
  command?: string;
  args?: string[];
  enabled: boolean;
  /** has headers or env values (kept encrypted) */
  hasSecret: boolean;
  createdAt: string;
};
export type NewMcpServer = {
  name: string;
  kind: "http" | "stdio";
  url?: string;
  /** "Header: value" lines, e.g. Authorization: Bearer … */
  headers?: string;
  command?: string;
  /** space-separated, quotes allowed */
  args?: string;
  /** KEY=value lines */
  env?: string;
};

/** A saved login or secret. The secret itself never leaves the main process. */
export type VaultItem = {
  id: string;
  kind: "login" | "secret";
  name: string;
  username?: string;
  site?: string;
  createdAt: string;
};
export type NewVaultItem = {
  kind: "login" | "secret";
  name: string;
  username?: string;
  site?: string;
  secret: string;
};

/** How much of the Claude plan is used, from Claude Code's own replies. */
export type UsageWindow = {
  /** 0..1 of the window used */
  used: number;
  /** when it resets (ISO time) */
  resetsAt: string;
};
export type ClaudeUsage = {
  fiveHour?: UsageWindow;
  week?: UsageWindow;
  /** when Kaamivo last heard these numbers (ISO time) */
  checkedAt: string;
};

export type AccountsStatus = Partial<
  Record<
    ProviderId,
    {
      installed: boolean;
      signedIn: boolean;
      email?: string;
      /** local servers (Ollama, LM Studio): answering, and their models */
      running?: boolean;
      models?: string[];
      detail?: string;
    }
  >
>;

/** Something an agent wants to do on this computer, waiting for the user's OK. */
export type Approval = {
  id: string;
  /** e.g. "PowerShell", "Write", "Read" */
  tool: string;
  /** the command or file it is about, as the user should see it */
  detail: string;
  /** one plain sentence, e.g. "Make a PowerPoint file on your Desktop" */
  summary?: string;
  /** e.g. "Always allow mouse, keyboard and screen"; missing = can't */
  always?: string;
};

/** One thing an agent did while replying (a tool it ran). */
export type Step = {
  id: string;
  /** e.g. "Running GOOGLECALENDAR_CREATE_EVENT" */
  label: string;
  status: "running" | "done";
};

export type AutomationSchedule =
  | { kind: "interval"; minutes: number }
  | { kind: "daily"; time: string }
  | { kind: "weekdays"; time: string };

/** A task an agent does on a schedule. */
export type Automation = {
  id: string;
  name: string;
  agentId: AgentId;
  /** what the agent is asked each time */
  prompt: string;
  schedule: AutomationSchedule;
  enabled: boolean;
  createdAt: string;
  nextRunAt?: string;
  lastRunAt?: string;
  lastResult?: "ok" | "skipped" | "error";
  lastDetail?: string;
  /** recent runs, oldest first (for the Schedule calendar) */
  runs?: AutomationRun[];
  /** the AI account hit its usage limit: try again after it resets, or skip */
  onLimit?: "wait" | "skip";
  /** Kaamivo was closed at the time: skip that run, or run it on opening */
  onMissed?: "skip" | "run";
};
export type AutomationRun = {
  at: string;
  result: "ok" | "skipped" | "error";
};
export type NewAutomation = Pick<
  Automation,
  "name" | "agentId" | "prompt" | "schedule"
> &
  Partial<Pick<Automation, "onLimit" | "onMissed">>;
export type AutomationsState = { items: Automation[]; keepAwake: boolean };

export type StreamEvent =
  | { requestId: string; type: "delta"; text: string }
  | {
      requestId: string;
      type: "started";
      /** an agent id, or "g:<id>" for a team chat */
      agent: AgentId;
      /** the message that started it (a schedule's), if new */
      userMessage?: ChatMessage;
      /** team chats: the member whose turn it is */
      speaker?: AgentId;
    }
  | { type: "group-idle"; group: string; thread: string }
  | { type: "removed"; agent: AgentId; ids: string[] }
  | { requestId: string; type: "step"; step: Step }
  | { requestId: string; type: "approval"; approval: Approval }
  | { requestId: string; type: "approval-done"; id: string }
  | { requestId: string; type: "done"; message: ChatMessage }
  | { requestId: string; type: "error"; message: ChatMessage };

/** Result of asking for a sign-in code. */
export type CodeRequest = {
  email: string;
  /** no account for this email yet; one is made when the code is verified */
  isNew: boolean;
  /** demo mode only: the code is shown on screen instead of being emailed */
  demoCode: string;
  /** when "Resend" becomes available again */
  resendInMs: number;
};

export type VerifyResult =
  | { ok: true; created: boolean; settings: Settings }
  | { ok: false; error: string };

/** The API the preload script exposes to the window as `window.kaamivo`. */
export type KaamivoApi = {
  settings: {
    get(): Promise<Settings>;
    update(patch: Partial<Settings>): Promise<Settings>;
  };
  agents: {
    list(): Promise<Agent[]>;
    create(input: NewAgent): Promise<Agent>;
    update(id: AgentId, patch: Partial<NewAgent>): Promise<Agent>;
    /** deletes the agent and its chat */
    remove(id: AgentId): Promise<Agent[]>;
    /** recent changes to its settings, newest first */
    history(id: AgentId): Promise<import("./agents").AgentChange[]>;
    /** puts one setting back the way it was before a change */
    undo(id: AgentId, changeId: string): Promise<Agent>;
    /** what it is told before each message (Prompt preview) */
    prompt(id: AgentId): Promise<string>;
  };
  auth: {
    requestCode(email: string): Promise<CodeRequest>;
    verifyCode(email: string, code: string): Promise<VerifyResult>;
  };
  keys: {
    status(): Promise<KeyStatus>;
    set(provider: ProviderId, key: string): Promise<KeyStatus>;
    remove(provider: ProviderId): Promise<KeyStatus>;
    test(choice: ModelChoice): Promise<{ ok: boolean; error?: string }>;
    /** sign in with the provider's account in the browser; saves the key */
    login(provider: ProviderId): Promise<KeyStatus>;
    cancelLogin(): Promise<void>;
    /** sign-in state of account-based providers (Claude Code) */
    accounts(): Promise<AccountsStatus>;
    /** opens a terminal running one of a provider's setup commands */
    terminal(
      provider: ProviderId,
      step: "install" | "signIn" | "start" | "pull",
    ): Promise<boolean>;
    /** latest Claude plan usage seen, or null before the first Claude reply */
    usage(): Promise<ClaudeUsage | null>;
    /** ask Claude Code for fresh numbers (free, takes a few seconds) */
    refreshUsage(): Promise<ClaudeUsage | null>;
  };
  memory: {
    list(agent: AgentId): Promise<MemoryItem[]>;
    add(agent: AgentId, text: string): Promise<MemoryItem[]>;
    remove(agent: AgentId, id: string): Promise<MemoryItem[]>;
    clear(agent: AgentId): Promise<MemoryItem[]>;
  };
  chat: {
    history(agent: AgentId): Promise<ChatMessage[]>;
    clear(agent: AgentId): Promise<void>;
    /** starts a reply; events arrive through onEvent */
    send(
      agent: AgentId,
      text: string,
      from?: AgentId,
      options?: SendOptions,
    ): Promise<{ requestId: string; userMessage: ChatMessage }>;
    cancel(requestId: string): Promise<void>;
    onEvent(listener: (event: StreamEvent) => void): () => void;
    /** react to or pin one message; returns the agent's updated chat */
    mark(
      agent: AgentId,
      messageId: string,
      patch: { reaction?: string | null; pinned?: boolean },
    ): Promise<ChatMessage[]>;
    /** answer an Approval: run it, or don't */
    approve(
      id: string,
      allow: boolean,
      all?: boolean | "always",
    ): Promise<void>;
    /** the steps this agent may do without asking ("Always allow") */
    alwaysAllowed(agent: string): Promise<{ key: string; label: string }[]>;
    /** forget one "Always allow" choice, or all of them */
    forgetAllowed(agent: string, key?: string): Promise<void>;
  };
  apps: {
    status(): Promise<AppsStatus>;
    /** opens the provider's sign-in in the browser; resolves when done */
    connect(app: string): Promise<AppsStatus>;
    cancelConnect(): Promise<void>;
    disconnect(app: string): Promise<AppsStatus>;
    /** save or remove the Composio project key (null removes) */
    setComposioKey(key: string | null): Promise<AppsStatus>;
  };
  mcp: {
    list(): Promise<McpServer[]>;
    add(server: NewMcpServer): Promise<McpServer[]>;
    setEnabled(id: string, enabled: boolean): Promise<McpServer[]>;
    remove(id: string): Promise<McpServer[]>;
  };
  automations: {
    list(): Promise<AutomationsState>;
    add(item: NewAutomation): Promise<AutomationsState>;
    update(
      id: string,
      patch: Partial<NewAutomation> & { enabled?: boolean },
    ): Promise<AutomationsState>;
    remove(id: string): Promise<AutomationsState>;
    runNow(id: string): Promise<AutomationsState>;
    setKeepAwake(on: boolean): Promise<AutomationsState>;
  };
  vault: {
    list(): Promise<VaultItem[]>;
    add(item: NewVaultItem): Promise<VaultItem[]>;
    addEnv(text: string): Promise<VaultItem[]>;
    remove(id: string): Promise<VaultItem[]>;
  };
  openExternal(url: string): Promise<void>;
  /** files an agent mentioned: only real files in your own folder */
  files: {
    /** the Windows file picker, for Attach files */
    pick(): Promise<import("./files").FileInfo[]>;
    /** the Windows folder picker; null when cancelled */
    pickFolder(): Promise<string | null>;
    info(paths: string[]): Promise<import("./files").FileInfo[]>;
    open(path: string): Promise<void>;
    reveal(path: string): Promise<void>;
  };
  groups: {
    list(): Promise<Group[]>;
    /** name is optional: it's made from the members, like OpenMausBot */
    create(input: { name?: string; members: AgentId[] }): Promise<Group>;
    update(
      id: string,
      patch: { name?: string; members?: AgentId[] },
    ): Promise<Group>;
    remove(id: string): Promise<Group[]>;
    threads(id: string): Promise<ThreadSummary[]>;
    history(id: string, threadId: string): Promise<ChatMessage[]>;
    /** rename, pin or archive a thread */
    updateThread(
      id: string,
      threadId: string,
      patch: { title?: string; pinned?: boolean; archived?: boolean },
    ): Promise<ThreadSummary>;
    /** no threadId: starts a new thread; replies arrive through chat.onEvent */
    send(
      id: string,
      text: string,
      threadId?: string,
    ): Promise<{ threadId: string; userMessage: ChatMessage }>;
    stop(threadId: string): Promise<void>;
  };
  usage: {
    /** sinceDays: only the last N days (streak and activity always cover all time) */
    summary(sinceDays?: number): Promise<UsageSummary>;
  };
  voice: {
    status(): Promise<VoiceStatus>;
    /** downloads the voice model once (progress arrives through onProgress) */
    prepare(): Promise<VoiceStatus>;
    /** 16 kHz mono audio → text, on this PC */
    transcribe(samples: Float32Array): Promise<string>;
    onProgress(listener: (status: VoiceStatus) => void): () => void;
  };
};
