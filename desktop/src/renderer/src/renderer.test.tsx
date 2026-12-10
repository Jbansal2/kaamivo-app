import type { FileInfo } from "@shared/files";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { Agent } from "@shared/agents";
import { defaultModel, providers } from "@shared/models";
import type {
  ChatMessage,
  KaamivoApi,
  KeyStatus,
  Settings,
  AppsStatus,
  AutomationsState,
  Group,
  ThreadSummary,
  MemoryItem,
  NewAutomation,
  McpServer,
  NewMcpServer,
  StreamEvent,
  VaultItem,
} from "@shared/types";
import App from "./App";
import Markdown, { parseBlocks } from "./Markdown";

function fakeApi(
  opts: {
    onboarded?: boolean;
    keys?: Partial<KeyStatus>;
    googleReady?: boolean;
    composioReady?: boolean;
    signedIn?: boolean;
    agents?: string[];
  } = {},
) {
  let agents: Agent[] = (opts.agents ?? ["Atlas", "Leo"]).map((name) => ({
    id: name.toLowerCase(),
    name,
    title: `${name} title`,
    purpose: `${name} helps with things.`,
    color: "#4f8cf7",
    shape: "square",
    createdAt: "",
  }));
  let settings: Settings = {
    defaultModel,
    onboarded: opts.onboarded ?? true,
    account:
      opts.signedIn === false
        ? null
        : { name: "Jitu", email: "jitu@example.com" },
  };
  let keys = {
    ...(Object.fromEntries(providers.map((p) => [p.id, false])) as KeyStatus),
    ...opts.keys,
  } as KeyStatus;
  const histories: Record<string, ChatMessage[]> = {};
  let vault: VaultItem[] = [];
  let autos: AutomationsState = { items: [], keepAwake: false };
  const mem: Record<string, MemoryItem[]> = {};
  let voiceState = { ready: false, downloading: false, progress: 0 };
  let groupList: Group[] = [];
  const threadList: Record<string, ThreadSummary[]> = {};
  let mcpServers: McpServer[] = [];
  let apps: AppsStatus = {
    connected: {},
    available: ["Google Calendar"],
    googleReady: opts.googleReady ?? true,
    composioReady: opts.composioReady ?? false,
    connectVia: opts.composioReady ? "own-key" : null,
  };
  let listener: (e: StreamEvent) => void = () => {};
  let n = 0;
  const msg = (
    role: ChatMessage["role"],
    text: string,
    extra: Partial<ChatMessage> = {},
  ): ChatMessage => ({
    id: `m${++n}`,
    role,
    text,
    at: "2026-10-26T10:00:00.000Z",
    ...extra,
  });
  const api: KaamivoApi = {
    settings: {
      get: async () => settings,
      update: async (patch) => (settings = { ...settings, ...patch }),
    },
    agents: {
      list: async () => agents,
      history: vi.fn(async () => []),
      undo: vi.fn(async (id: string) => agents.find((a) => a.id === id)!),
      prompt: vi.fn(async () => "You are an agent."),
      create: vi.fn(async (input) => {
        if (!input.name.trim()) throw new Error("Give your agent a name.");
        const agent: Agent = {
          ...input,
          id: input.name.toLowerCase().replace(/\s+/g, "-"),
          createdAt: "",
        };
        agents = [...agents, agent];
        histories[agent.id] = [
          msg(
            "assistant",
            `Hi, I'm ${agent.name}. What would you like me to do?`,
          ),
        ];
        return agent;
      }),
      update: vi.fn(async (id, patch) => {
        agents = agents.map((a) => (a.id === id ? { ...a, ...patch } : a));
        return agents.find((a) => a.id === id)!;
      }),
      remove: vi.fn(async (id) => (agents = agents.filter((a) => a.id !== id))),
    },
    auth: {
      // fake sign-in: code is always 12345678; known@example.com already exists
      requestCode: vi.fn(async (email: string) => ({
        email: email.toLowerCase(),
        isNew: email.toLowerCase() !== "known@example.com",
        demoCode: "12345678",
        resendInMs: 30_000,
      })),
      verifyCode: vi.fn(async (email: string, code: string) => {
        if (code !== "12345678")
          return {
            ok: false as const,
            error: "That code isn't right. 4 tries left.",
          };
        settings = {
          ...settings,
          account: { name: email.split("@")[0], email },
        };
        return { ok: true as const, created: true, settings };
      }),
    },
    keys: {
      status: async () => keys,
      set: vi.fn(async (provider) => (keys = { ...keys, [provider]: true })),
      remove: async (provider) => (keys = { ...keys, [provider]: false }),
      test: async () => ({ ok: true }),
      login: vi.fn(async (provider) => (keys = { ...keys, [provider]: true })),
      cancelLogin: vi.fn(async () => {}),
      refreshUsage: async () => null,
      usage: async () => ({
        fiveHour: {
          used: 0.95,
          resetsAt: new Date(Date.now() + 3600e3).toISOString(),
        },
        week: {
          used: 0.76,
          resetsAt: new Date(Date.now() + 86400e3 * 2).toISOString(),
        },
        checkedAt: new Date().toISOString(),
      }),
      accounts: async () => ({
        claudecode: {
          installed: true,
          signedIn: !!keys.claudecode,
          email: keys.claudecode ? "jitu@example.com" : undefined,
        },
        codex: { installed: false, signedIn: false },
        ollama: {
          installed: true,
          signedIn: true,
          running: true,
          models: ["qwen2.5:3b", "gemma3:4b"],
        },
      }),
      terminal: vi.fn(async () => true),
    },
    chat: {
      history: async (agent) => histories[agent] ?? [],
      clear: async (agent) => void (histories[agent] = []),
      send: vi.fn(async (agent, text) => {
        const userMessage = msg("user", text);
        (histories[agent] ??= []).push(userMessage);
        return { requestId: `r${n}`, userMessage };
      }),
      cancel: vi.fn(async () => {}),
      approve: vi.fn(async () => {}),
      alwaysAllowed: vi.fn(async () => [] as { key: string; label: string }[]),
      forgetAllowed: vi.fn(async () => {}),
      mark: vi.fn(async (agent, messageId, patch) => {
        histories[agent] = (histories[agent] ?? []).map((m) =>
          m.id === messageId
            ? {
                ...m,
                ...("reaction" in patch
                  ? { reaction: patch.reaction ?? undefined }
                  : {}),
                ...("pinned" in patch ? { pinned: patch.pinned } : {}),
              }
            : m,
        );
        return histories[agent];
      }),
      onEvent: (l) => {
        listener = l;
        return () => {};
      },
    },
    apps: {
      status: async () => apps,
      connect: vi.fn(async (app: string) => {
        apps = {
          ...apps,
          connected: {
            ...apps.connected,
            [app]: {
              email: "jitu@gmail.com",
              connectedAt: new Date().toISOString(),
            },
          },
        };
        return apps;
      }),
      cancelConnect: vi.fn(async () => {}),
      setComposioKey: vi.fn(async (key: string | null) => {
        apps = {
          ...apps,
          composioReady: key !== null,
          connectVia: key !== null ? "own-key" : null,
          available:
            key !== null
              ? ["Google Calendar", "Slack", "Notion"]
              : ["Google Calendar"],
        };
        return apps;
      }),
      disconnect: vi.fn(async (app: string) => {
        const connected = { ...apps.connected };
        delete connected[app];
        apps = { ...apps, connected };
        return apps;
      }),
    },
    mcp: {
      list: async () => mcpServers,
      add: vi.fn(async (server: NewMcpServer) => {
        mcpServers = [
          ...mcpServers,
          {
            id: `m${mcpServers.length + 1}`,
            name: server.name,
            kind: server.kind,
            url: server.url,
            enabled: true,
            hasSecret: !!server.headers,
            createdAt: new Date().toISOString(),
          },
        ];
        return mcpServers;
      }),
      setEnabled: vi.fn(async (id: string, enabled: boolean) => {
        mcpServers = mcpServers.map((m) =>
          m.id === id ? { ...m, enabled } : m,
        );
        return mcpServers;
      }),
      remove: vi.fn(
        async (id: string) =>
          (mcpServers = mcpServers.filter((m) => m.id !== id)),
      ),
    },
    memory: {
      list: async (agent: string) => mem[agent] ?? [],
      add: vi.fn(async (agent: string, text: string) => {
        mem[agent] = [
          ...(mem[agent] ?? []),
          {
            id: `m${(mem[agent] ?? []).length + 1}`,
            text,
            at: new Date().toISOString(),
          },
        ];
        return mem[agent];
      }),
      remove: vi.fn(async (agent: string, id: string) => {
        mem[agent] = (mem[agent] ?? []).filter((m) => m.id !== id);
        return mem[agent];
      }),
      clear: vi.fn(async (agent: string) => (mem[agent] = [])),
    },
    automations: {
      list: async () => autos,
      add: vi.fn(async (item: NewAutomation) => {
        autos = {
          ...autos,
          items: [
            ...autos.items,
            {
              ...item,
              id: `a${autos.items.length + 1}`,
              enabled: true,
              createdAt: new Date().toISOString(),
              nextRunAt: new Date(Date.now() + 3600e3).toISOString(),
            },
          ],
        };
        return autos;
      }),
      update: vi.fn(async (id: string, patch: { enabled?: boolean }) => {
        autos = {
          ...autos,
          items: autos.items.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        };
        return autos;
      }),
      remove: vi.fn(async (id: string) => {
        autos = { ...autos, items: autos.items.filter((a) => a.id !== id) };
        return autos;
      }),
      runNow: vi.fn(async () => autos),
      setKeepAwake: vi.fn(
        async (on: boolean) => (autos = { ...autos, keepAwake: on }),
      ),
    },
    vault: {
      list: async () => vault,
      add: vi.fn(async (item) => {
        vault = [
          ...vault,
          {
            id: `v${vault.length + 1}`,
            kind: item.kind,
            name: item.name,
            username: item.username,
            site: item.site,
            createdAt: new Date().toISOString(),
          },
        ];
        return vault;
      }),
      addEnv: async () => vault,
      remove: async (id) => (vault = vault.filter((v) => v.id !== id)),
    },
    openExternal: vi.fn(async () => {}),
    files: {
      pick: vi.fn(async () => [] as FileInfo[]),
      pickFolder: vi.fn(async () => null),
      info: vi.fn(async (paths: string[]) =>
        paths
          .filter((p) => p.endsWith(".pptx"))
          .map((p) => ({
            path: p,
            name: p.split("\\").pop()!,
            size: 41516,
            ext: "pptx",
          })),
      ),
      open: vi.fn(async () => {}),
      reveal: vi.fn(async () => {}),
    },
    groups: {
      list: async () => groupList,
      create: vi.fn(async (input: { name?: string; members: string[] }) => {
        const g = {
          id: `g${groupList.length + 1}`,
          name: input.name ?? input.members.join(", "),
          members: input.members,
          createdAt: "",
        };
        groupList = [...groupList, g];
        return g;
      }),
      update: vi.fn(async (id: string, patch: { members?: string[] }) => {
        groupList = groupList.map((g) =>
          g.id === id ? { ...g, ...patch } : g,
        );
        return groupList.find((g) => g.id === id)!;
      }),
      remove: vi.fn(
        async (id: string) =>
          (groupList = groupList.filter((g) => g.id !== id)),
      ),
      threads: vi.fn(async (id: string) => threadList[id] ?? []),
      history: async () => [],
      updateThread: vi.fn(async () => ({}) as never),
      send: vi.fn(async (id: string, text: string, threadId?: string) => {
        const tid = threadId ?? `t${(threadList[id]?.length ?? 0) + 1}`;
        if (!threadId)
          threadList[id] = [
            ...(threadList[id] ?? []),
            {
              id: tid,
              title: text,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              firstText: text,
              replies: 0,
              lastReplyAt: null,
              repliers: [],
            },
          ];
        return { threadId: tid, userMessage: msg("user", text) };
      }),
      stop: vi.fn(async () => {}),
    },
    usage: {
      summary: vi.fn(async (days?: number) => ({
        streak: { current: 3, longest: 5, activeToday: true },
        activeDays: 9,
        firstDay: "2026-11-01",
        total: {
          messages: days ? 4 : 20,
          replies: days ? 4 : 18,
          inputTokens: 12000,
          outputTokens: 3400,
          estimatedTokens: 0,
        },
        agents: [
          {
            id: "atlas",
            name: "Atlas",
            messages: 12,
            replies: 11,
            inputTokens: 9000,
            outputTokens: 2400,
            estimatedTokens: 0,
            lastDay: "2026-11-30",
          },
        ],
        activity: { "2026-11-30": 6 },
      })),
    },
    voice: {
      status: vi.fn(async () => voiceState),
      prepare: vi.fn(
        async () =>
          (voiceState = { ready: true, downloading: false, progress: 100 }),
      ),
      transcribe: vi.fn(async () => "kal ki meeting yaad dilana"),
      onProgress: () => () => {},
    },
  };
  window.kaamivo = api;
  return {
    api,
    emit: (e: StreamEvent) => act(() => listener(e)),
    msg,
    histories,
  };
}

beforeAll(() => {
  // jsdom has no layout; the chat only needs these to exist
  Element.prototype.scrollTo = () => {};
});

it("shows desktop launch guidance when the preload bridge is unavailable", () => {
  const previous = window.kaamivo;
  Reflect.deleteProperty(window, "kaamivo");
  try {
    render(<App />);
    expect(
      screen.getByRole("heading", { name: "Open Kaamivo on your desktop" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to the Kaamivo website" }),
    ).toHaveAttribute("href", "http://127.0.0.1:5173/");
  } finally {
    window.kaamivo = previous;
  }
});

describe("Markdown", () => {
  it("parses blocks", () => {
    expect(
      parseBlocks(
        "# Title\n\n- a\n- b\n\n1. one\n\n```\ncode\n```\n> quote\n\npara\nline",
      ).map((b) => b.type),
    ).toEqual(["heading", "list", "list", "code", "quote", "para"]);
  });

  it("formats code and links inside bold text", () => {
    render(
      <Markdown text={"**`react`**: core API and **1. `packages/` folder**"} />,
    );
    expect(screen.queryByText(/`/)).toBeNull();
    const code = screen.getByText("react");
    expect(code.tagName).toBe("CODE");
    expect(code.closest("strong")).not.toBeNull();
    expect(screen.getByText("packages/").tagName).toBe("CODE");
  });

  it("renders inline formatting without raw HTML and opens links outside", () => {
    const { container } = render(
      <Markdown
        text={
          "**bold** and `code` <img src=x onerror=alert(1)> [site](https://kaamivo.com)"
        }
      />,
    );
    expect(container.querySelector("strong")).toHaveTextContent("bold");
    expect(container.querySelector("code")).toHaveTextContent("code");
    expect(container.querySelector("img")).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "site" }));
    expect(window.kaamivo.openExternal).toHaveBeenCalledWith(
      "https://kaamivo.com",
    );
  });

  beforeEach(() => fakeApi());
});

// the last open chat lives in storage; start every test fresh
beforeEach(() => localStorage.removeItem("kaamivo.lastChat"));

describe("App", () => {
  it("reopens the chat that was open when the app was closed", async () => {
    fakeApi({ keys: { anthropic: true } });
    const first = render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Agents" });
    fireEvent.click(within(nav).getByRole("button", { name: /Leo/ }));
    await screen.findByRole("textbox", { name: "Message Leo" });
    first.unmount();
    render(<App />);
    expect(
      await screen.findByRole("textbox", { name: "Message Leo" }),
    ).toBeInTheDocument();
  });

  it("onboards: save a key, then start", async () => {
    const { api } = fakeApi({ onboarded: false });
    render(<App />);
    expect(
      await screen.findByRole("heading", { name: /Meet your crew/ }),
    ).toBeInTheDocument();
    const start = screen.getByRole("button", { name: "Start working" });
    expect(start).toBeDisabled();
    fireEvent.click(screen.getByRole("tab", { name: /OpenAI/ }));
    fireEvent.change(screen.getByLabelText("OpenAI API key"), {
      target: { value: "sk-abc" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));
    await waitFor(() => expect(start).toBeEnabled());
    expect(api.keys.set).toHaveBeenCalledWith("openai", "sk-abc");
    fireEvent.click(start);
    // only an OpenAI key was added, so the default model switches to OpenAI
    expect(
      await screen.findByRole("button", { name: /OpenAI · gpt-5/ }),
    ).toBeInTheDocument();
  });

  it("sends, streams a reply and shows it", async () => {
    const { api, emit, msg } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const box = await screen.findByRole("textbox", { name: "Message Atlas" });
    fireEvent.change(box, { target: { value: "Find leads" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() =>
      expect(api.chat.send).toHaveBeenCalledWith(
        "atlas",
        "Find leads",
        undefined,
        {},
      ),
    );
    const requestId = (
      await (api.chat.send as ReturnType<typeof vi.fn>).mock.results[0].value
    ).requestId;
    expect(
      await screen.findByLabelText("Atlas is thinking"),
    ).toBeInTheDocument();
    emit({ requestId, type: "delta", text: "Here are **three**" });
    expect(screen.getByText("three")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(api.chat.cancel).toHaveBeenCalledWith(requestId);
    emit({
      requestId,
      type: "done",
      message: msg("assistant", "Here are **three** leads."),
    });
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    expect(
      within(screen.getByRole("main")).getByText(/leads\./),
    ).toBeInTheDocument();
  });

  it("reacts to, replies to and pins a message from its hover actions", async () => {
    const { api, emit, msg } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const box = await screen.findByRole("textbox", { name: "Message Atlas" });
    fireEvent.change(box, { target: { value: "Find leads" } });
    fireEvent.keyDown(box, { key: "Enter" });
    const requestId = (await vi.mocked(api.chat.send).mock.results[0].value)
      .requestId;
    const reply = msg("assistant", "Here are **three** leads.");
    // the fake keeps the reply in the saved chat, like the real app does
    (await api.chat.history("atlas")).push(reply);
    emit({ requestId, type: "done", message: reply });
    await screen.findByText("three");

    const actions = screen.getAllByRole("button", { name: "More actions" });
    const last = actions[actions.length - 1];

    // react 👍
    // only the agent's reply can be reacted to, not your own message
    expect(actions).toHaveLength(2);
    const reacts = screen.getAllByRole("button", { name: "React" });
    expect(reacts).toHaveLength(1);
    fireEvent.click(reacts[0]);
    fireEvent.click(screen.getByRole("button", { name: "React 👍" }));
    await waitFor(() =>
      expect(api.chat.mark).toHaveBeenCalledWith("atlas", reply.id, {
        reaction: "👍",
      }),
    );
    expect(
      await screen.findByRole("button", { name: "Remove reaction 👍" }),
    ).toBeInTheDocument();

    // show raw markdown
    fireEvent.click(last);
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Show raw markdown" }),
    );
    expect(screen.getByText("Here are **three** leads.")).toBeInTheDocument();

    // reply quotes the message into the box
    fireEvent.click(last);
    fireEvent.click(screen.getByRole("menuitem", { name: "Reply" }));
    expect(box).toHaveValue("> Here are **three** leads.\n\n");

    // pin
    fireEvent.click(last);
    fireEvent.click(screen.getByRole("menuitem", { name: "Pin message" }));
    expect(await screen.findByLabelText("Pinned")).toBeInTheDocument();

    // copy message ID
    const writeText = vi.fn(async () => {});
    Object.assign(navigator, { clipboard: { writeText } });
    fireEvent.click(last);
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy message ID" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(reply.id));
  });

  it("shows what the agent is doing while it works, then folds it away", async () => {
    const { api, emit, msg } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const box = await screen.findByRole("textbox", { name: "Message Atlas" });
    fireEvent.change(box, { target: { value: "add a meeting" } });
    fireEvent.keyDown(box, { key: "Enter" });
    const { requestId } = await vi.mocked(api.chat.send).mock.results[0].value;
    await screen.findByLabelText("Atlas is thinking");
    emit({
      requestId,
      type: "step",
      step: {
        id: "t1",
        label: "Running COMPOSIO_SEARCH_TOOLS",
        status: "running",
      },
    });
    expect(await screen.findByText("Thinking it through")).toBeInTheDocument();
    expect(
      screen.getAllByText("Running COMPOSIO_SEARCH_TOOLS").length,
    ).toBeGreaterThan(0);
    // the agent list shows the running step too
    const nav = screen.getByRole("navigation", { name: "Agents" });
    expect(
      within(nav).getByText("Running COMPOSIO_SEARCH_TOOLS"),
    ).toBeInTheDocument();
    emit({
      requestId,
      type: "step",
      step: { id: "t1", label: "", status: "done" },
    });
    expect(screen.getByText("✓")).toBeInTheDocument();
    const reply = {
      ...msg("assistant", "Added it."),
      steps: ["Running COMPOSIO_SEARCH_TOOLS"],
      durationMs: 15_000,
    };
    emit({ requestId, type: "done", message: reply });
    // folds into "2 steps · 15s ›" (the tool, then writing the reply)
    const head = await screen.findByRole("button", { name: /2 steps\s*15s/ });
    expect(head).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Thinking it through")).toBeNull();
    fireEvent.click(head);
    expect(screen.getByText("Wrote the reply")).toBeInTheDocument();
  });

  it("turns a long paste into a chip and sends it under the typed text", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const box = await screen.findByRole("textbox", { name: "Message Atlas" });
    const long = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join(
      "\n",
    );
    fireEvent.paste(box, { clipboardData: { getData: () => long } });
    expect(box).toHaveValue("");
    expect(screen.getByText("PASTED")).toBeInTheDocument();
    expect(screen.getByText(/20 lines/)).toBeInTheDocument();
    // a short paste goes into the box as usual (the browser handles it)
    fireEvent.paste(box, { clipboardData: { getData: () => "short" } });
    expect(screen.getAllByText("PASTED")).toHaveLength(1);
    fireEvent.change(box, { target: { value: "Summarise this" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() =>
      expect(api.chat.send).toHaveBeenCalledWith(
        "atlas",
        `Summarise this\n\n${long}`,
        undefined,
        {},
      ),
    );
    expect(screen.queryByText("PASTED")).toBeNull();
  });

  it("removes a pasted chip", async () => {
    fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const box = await screen.findByRole("textbox", { name: "Message Atlas" });
    fireEvent.paste(box, {
      clipboardData: { getData: () => "x".repeat(1000) },
    });
    fireEvent.click(screen.getByRole("button", { name: "Remove pasted text" }));
    expect(screen.queryByText("PASTED")).toBeNull();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("marks replies from other agents as unread", async () => {
    const { emit, msg } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Agents" });
    fireEvent.click(within(nav).getByRole("button", { name: /Leo/ }));
    const box = await screen.findByRole("textbox", { name: "Message Leo" });
    fireEvent.change(box, { target: { value: "hi" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByLabelText("Leo is thinking");
    fireEvent.click(within(nav).getByRole("button", { name: /Atlas/ }));
    emit({
      requestId: "r1",
      type: "done",
      message: msg("assistant", "Hello from Leo"),
    });
    expect(within(nav).getByLabelText("New reply")).toBeInTheDocument();
    expect(within(nav).getByText("Hello from Leo")).toBeInTheDocument();
  });

  it("shows settings with key status", async () => {
    fakeApi({ keys: { gemini: true } });
    render(<App />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Account menu" }),
    );
    // the account menu shows who is signed in, then opens Settings
    expect(
      screen.getByRole("menuitem", { name: /jitu@example.com/ }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: /^Settings/ }));
    expect(screen.queryByRole("menu", { name: "Account" })).toBeNull();
    // Settings opens on This computer; keys live under AI
    expect(
      screen.getByRole("heading", { name: "This computer" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1 ready ›")).toBeInTheDocument();
    fireEvent.click(
      within(
        screen.getByRole("navigation", { name: "Settings sections" }),
      ).getByRole("button", { name: "AI" }),
    );
    expect(screen.getByRole("heading", { name: "AI" })).toBeInTheDocument();
    // a key and Ollama (found on this PC) are ready; the others offer Set up
    expect(
      await screen.findByRole("button", { name: "Manage Ollama (on this PC)" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Manage / })).toHaveLength(2);
    expect(
      screen.getAllByRole("button", { name: /^Set up / }).length,
    ).toBeGreaterThan(0);
    fireEvent.click(
      screen.getByRole("button", { name: "Manage Gemini (Google)" }),
    );
    expect(screen.getAllByText(/Key saved/)).toHaveLength(1);
    // OpenRouter can be set up by signing in, not only with a key
    fireEvent.click(screen.getByRole("button", { name: "Set up OpenRouter" }));
    fireEvent.click(
      screen.getByRole("button", { name: /Sign in with OpenRouter/ }),
    );
    await waitFor(() =>
      expect(window.kaamivo!.keys.login).toHaveBeenCalledWith("openrouter"),
    );
    expect(
      await screen.findByRole("button", { name: "Manage OpenRouter" }),
    ).toBeInTheDocument();
    // like OpenMausBot: plans you already have need no key
    expect(
      screen.getByRole("heading", { name: "No key needed" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/Installed · Not signed in/),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Set up Claude (your account)" }),
    );
    expect(screen.getByText("claude")).toBeInTheDocument();
    // ChatGPT plan: install Codex, then sign in, each with its command
    fireEvent.click(
      screen.getByRole("button", { name: "Set up ChatGPT (your plan)" }),
    );
    expect(
      screen.getByText("npm install -g @openai/codex"),
    ).toBeInTheDocument();
    expect(screen.getByText("codex login")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Open codex login in Terminal" }),
    );
    await waitFor(() =>
      expect(window.kaamivo!.keys.terminal).toHaveBeenCalledWith(
        "codex",
        "signIn",
      ),
    );
    expect(await screen.findByText(/Terminal opened/)).toBeInTheDocument();
    // Ollama shows the models found on this PC
    fireEvent.click(
      screen.getByRole("button", { name: "Manage Ollama (on this PC)" }),
    );
    expect(screen.getByText("qwen2.5:3b")).toBeInTheDocument();
    expect(screen.getByText("gemma3:4b")).toBeInTheDocument();
    // more key providers (Groq, ...) open below the main list
    expect(screen.queryByText("Groq")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /More providers/ }));
    expect(screen.getByText("Groq")).toBeInTheDocument();
    // models are picked per agent when it's made, not in Settings
    expect(screen.queryByText("Model per agent")).toBeNull();
  });

  it("starts on the create screen when there are no agents", async () => {
    const { api } = fakeApi({ agents: [], keys: { anthropic: true } });
    render(<App />);
    expect(
      await screen.findByRole("button", { name: /Create your first agent/ }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("region", { name: "Create your first agent" }),
    ).toBeInTheDocument();
    // no built-in agents
    expect(screen.queryByText("Atlas")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Create agent" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Give your agent a name.",
    );
    expect(api.agents.create).not.toHaveBeenCalled();

    // no suggestion cards: the user fills the form
    expect(screen.queryByText("Suggestions")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Name/), {
      target: { value: "Trip Planner" },
    });
    fireEvent.change(screen.getByLabelText("Role description"), {
      target: { value: "Plan trips and compare options." },
    });
    fireEvent.click(screen.getByRole("radio", { name: "Hexagon" }));
    fireEvent.click(screen.getByRole("radio", { name: "Colour 1" }));
    fireEvent.change(screen.getByLabelText("Job title"), {
      target: { value: "Weekend trips" },
    });
    // the model comes from Settings now, so there's no picker here
    expect(screen.queryByLabelText("Model")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Create agent" }));

    expect(
      await screen.findByRole("textbox", { name: "Message Trip Planner" }),
    ).toBeInTheDocument();
    expect(api.agents.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Trip Planner",
        shape: "hex",
        color: "#f2555a",
        title: "Weekend trips",
      }),
    );
    expect(
      screen.getByRole("heading", { name: "Trip Planner" }),
    ).toBeInTheDocument();
    // the new agent says hello instead of an empty chat
    expect(
      (
        await screen.findAllByText(
          "Hi, I'm Trip Planner. What would you like me to do?",
        )
      ).length,
    ).toBeGreaterThan(0);
  });

  it("renames, pins, marks unread and deletes from the row menu", async () => {
    const { api } = fakeApi({ agents: ["Atlas", "Leo", "Nova"] });
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Agents" });
    const options = () =>
      within(nav).getAllByRole("button", { name: "Options" });
    const rows = () =>
      within(nav)
        .getAllByRole("button")
        .filter((b) => b.getAttribute("aria-label") !== "Options");

    // pin Nova: it moves to the top
    fireEvent.click(options()[2]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Pin" }));
    expect(rows()[0]).toHaveTextContent("Nova");
    expect(within(rows()[0]).getByLabelText("Pinned")).toBeInTheDocument();

    // mark Leo as unread, then read again
    fireEvent.click(options()[2]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Mark as unread" }));
    expect(within(nav).getByLabelText("New reply")).toBeInTheDocument();

    // rename Atlas in place
    fireEvent.click(options()[1]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    const input = screen.getByRole("textbox", { name: "New name for Atlas" });
    fireEvent.change(input, { target: { value: "Atlas Prime" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.blur(input);
    await waitFor(() =>
      expect(api.agents.update).toHaveBeenCalledWith("atlas", {
        name: "Atlas Prime",
      }),
    );

    // delete asks first
    fireEvent.click(options()[0]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(screen.getByText("Delete Nova and its chat?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(api.agents.remove).toHaveBeenCalledWith("nova"));
    localStorage.clear(); // pins live in storage; don't leak into other tests
  });

  it("asks before an agent uses the computer", async () => {
    const { emit, api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Agents" });
    fireEvent.click(within(nav).getByRole("button", { name: /Atlas/ }));
    const box = await screen.findByRole("textbox", { name: "Message Atlas" });
    fireEvent.change(box, { target: { value: "open youtube" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByLabelText("Atlas is thinking");
    const { requestId } = await vi.mocked(api.chat.send).mock.results[0].value;
    emit({
      requestId,
      type: "approval",
      approval: {
        id: "ap-1",
        tool: "PowerShell",
        detail: "Start-Process chrome 'https://youtube.com'",
        summary: "Open an app or file",
      },
    });
    // one short line; the exact command waits under Details
    const card = screen.getByRole("group", {
      name: "Atlas wants to: Open an app or file",
    });
    expect(card).toHaveTextContent("Atlas wants to open an app or file");
    expect(card).not.toHaveTextContent("Start-Process chrome");
    fireEvent.click(within(card).getByRole("button", { name: "Details" }));
    expect(card).toHaveTextContent("Start-Process chrome");
    fireEvent.click(within(card).getByRole("button", { name: "Allow" }));
    expect(api.chat.approve).toHaveBeenCalledWith("ap-1", true, undefined);
    emit({ requestId, type: "approval-done", id: "ap-1" });
    expect(screen.queryByRole("group", { name: /Atlas wants to/ })).toBeNull();
    // a step that can be remembered offers Always allow
    emit({
      requestId,
      type: "approval",
      approval: {
        id: "ap-2",
        tool: "Mouse",
        detail: "Click at (1, 2)",
        always: "Always allow mouse, keyboard and screen",
      },
    });
    const next = screen.getByRole("group", { name: /Atlas wants to/ });
    fireEvent.click(within(next).getByRole("button", { name: "Always allow" }));
    expect(api.chat.approve).toHaveBeenCalledWith("ap-2", true, "always");
  });

  it("saves a login in the Vault without showing the password", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Open settings" }),
    );
    fireEvent.click(
      within(
        screen.getByRole("navigation", { name: "Settings sections" }),
      ).getByRole("button", { name: "Vault" }),
    );
    expect(await screen.findByText("Nothing saved yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add ⌄" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Add a login" }));
    const form = screen.getByRole("form", { name: "New login" });
    fireEvent.change(within(form).getByLabelText("Name"), {
      target: { value: "Gmail" },
    });
    fireEvent.change(within(form).getByLabelText("Username or email"), {
      target: { value: "me@example.com" },
    });
    const password = within(form).getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    fireEvent.change(password, { target: { value: "hunter2" } });
    fireEvent.click(within(form).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(api.vault.add).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "login",
          name: "Gmail",
          secret: "hunter2",
        }),
      ),
    );
    expect(await screen.findByText("Gmail")).toBeInTheDocument();
    expect(screen.getByText("me@example.com")).toBeInTheDocument();
    expect(screen.queryByText("hunter2")).toBeNull();
  });

  it("connects and disconnects Google Calendar from the Marketplace", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Marketplace" }));
    fireEvent.change(screen.getByLabelText("Search apps"), {
      target: { value: "calendar" },
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Connect Google Calendar" }),
    );
    await waitFor(() =>
      expect(api.apps.connect).toHaveBeenCalledWith("Google Calendar"),
    );
    expect(await screen.findByText("✓ jitu@gmail.com")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Disconnect Google Calendar" }),
    );
    expect(
      await screen.findByRole("button", { name: "Connect Google Calendar" }),
    ).toBeInTheDocument();
  });

  it("connects any app through Composio once its key is saved", async () => {
    const { api } = fakeApi({ keys: { anthropic: true }, googleReady: false });
    render(<App />);
    // without a key, Slack explains where to add one
    fireEvent.click(await screen.findByRole("button", { name: "Marketplace" }));
    fireEvent.change(screen.getByLabelText("Search apps"), {
      target: { value: "slack" },
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Connect Slack" }),
    );
    expect(await screen.findByText(/add a Composio key/)).toBeInTheDocument();
    expect(api.apps.connect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close marketplace" }));

    // add the key in Settings → AI → Other services
    fireEvent.click(screen.getByRole("button", { name: "Open settings" }));
    fireEvent.click(
      within(
        screen.getByRole("navigation", { name: "Settings sections" }),
      ).getByRole("button", { name: "AI" }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Set up Composio" }),
    );
    fireEvent.change(screen.getByLabelText("Composio API key"), {
      target: { value: "ak_test_123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save key" }));
    await waitFor(() =>
      expect(api.apps.setComposioKey).toHaveBeenCalledWith("ak_test_123"),
    );
    expect(await screen.findByText(/Ready · Connect apps/)).toBeInTheDocument();
  });

  it("explains when Google sign-in isn't set up in this build", async () => {
    const { api } = fakeApi({ keys: { anthropic: true }, googleReady: false });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Marketplace" }));
    fireEvent.change(screen.getByLabelText("Search apps"), {
      target: { value: "calendar" },
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Connect Google Calendar" }),
    );
    expect(
      await screen.findByText(/Google sign-in isn't set up/),
    ).toBeInTheDocument();
    expect(api.apps.connect).not.toHaveBeenCalled();
  });

  it("adds, turns off and removes an MCP server from the Marketplace", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Marketplace" }));
    fireEvent.click(screen.getByRole("button", { name: "MCP servers" }));
    expect(await screen.findByText("No MCP servers yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "+ Add server" }));
    const form = screen.getByRole("form", { name: "Add MCP server" });
    fireEvent.change(within(form).getByLabelText("Name"), {
      target: { value: "notion" },
    });
    fireEvent.change(within(form).getByLabelText("Server URL"), {
      target: { value: "https://mcp.notion.com/mcp" },
    });
    fireEvent.change(within(form).getByLabelText(/Headers/), {
      target: { value: "Authorization: Bearer secret-token" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Add server" }));
    await waitFor(() =>
      expect(api.mcp.add).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "http",
          name: "notion",
          url: "https://mcp.notion.com/mcp",
        }),
      ),
    );
    expect(
      await screen.findByText("https://mcp.notion.com/mcp"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/secret-token/)).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Use notion" }));
    await waitFor(() =>
      expect(api.mcp.setEnabled).toHaveBeenCalledWith("m1", false),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove notion" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(await screen.findByText("No MCP servers yet.")).toBeInTheDocument();
  });

  it("creates a routine like OpenBot: pick an agent, then fill the Routine panel", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Account menu" }),
    );
    // there's no separate Automations item any more; Schedule leads there
    expect(screen.queryByRole("menuitem", { name: "Automations" })).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Schedule" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Create schedule" }),
    );
    const picker = screen.getByRole("menu", { name: "Pick an agent" });
    fireEvent.click(within(picker).getByRole("menuitem", { name: "Atlas" }));
    // Atlas's chat opens with the Routine panel beside it
    const panel = await screen.findByRole("complementary", { name: "Routine" });
    expect(
      screen.getByRole("textbox", { name: "Message Atlas" }),
    ).toBeInTheDocument();
    expect(within(panel).getByText("No runs yet.")).toBeInTheDocument();
    const name = within(panel).getByLabelText("Name");
    fireEvent.change(name, { target: { value: "Morning check" } });
    fireEvent.blur(name);
    expect(api.automations.add).not.toHaveBeenCalled(); // needs an instruction too
    const instruction = within(panel).getByLabelText("Instruction");
    fireEvent.change(instruction, {
      target: { value: "Check my calendar for today." },
    });
    fireEvent.blur(instruction);
    await waitFor(() =>
      expect(api.automations.add).toHaveBeenCalledWith({
        name: "Morning check",
        agentId: "atlas",
        prompt: "Check my calendar for today.",
        schedule: { kind: "daily", time: "09:00" },
        onLimit: "wait",
        onMissed: "skip",
      }),
    );
    expect(await within(panel).findByRole("status")).toHaveTextContent("Saved");
    // Daily · on Every day · at 9 AM → 8 PM
    fireEvent.click(within(panel).getByRole("button", { name: "Time: 9 AM" }));
    fireEvent.change(within(panel).getByLabelText("Hour"), {
      target: { value: "8" },
    });
    fireEvent.click(within(panel).getByRole("button", { name: "PM" }));
    await waitFor(() =>
      expect(api.automations.update).toHaveBeenLastCalledWith(
        "a1",
        expect.objectContaining({ schedule: { kind: "daily", time: "20:00" } }),
      ),
    );
    fireEvent.click(
      within(panel).getByRole("button", { name: "Which days: Every day" }),
    );
    fireEvent.click(
      within(panel).getByRole("menuitemradio", { name: /Weekdays/ }),
    );
    await waitFor(() =>
      expect(api.automations.update).toHaveBeenLastCalledWith(
        "a1",
        expect.objectContaining({
          schedule: { kind: "weekdays", time: "20:00" },
        }),
      ),
    );
    fireEvent.change(
      within(panel).getByLabelText(
        "If Kaamivo was closed at the scheduled time",
      ),
      { target: { value: "run" } },
    );
    await waitFor(() =>
      expect(api.automations.update).toHaveBeenLastCalledWith(
        "a1",
        expect.objectContaining({ onMissed: "run" }),
      ),
    );
    fireEvent.click(within(panel).getByRole("switch", { name: "Active" }));
    await waitFor(() =>
      expect(api.automations.update).toHaveBeenLastCalledWith(
        "a1",
        expect.objectContaining({ enabled: false }),
      ),
    );
    fireEvent.click(within(panel).getByRole("button", { name: "Test run" }));
    await waitFor(() =>
      expect(api.automations.runNow).toHaveBeenCalledWith("a1"),
    );
    fireEvent.click(
      within(panel).getByRole("button", { name: "Close routine" }),
    );
    expect(screen.queryByRole("complementary", { name: "Routine" })).toBeNull();
  });

  it("shows schedules on a month calendar, like OpenBot's Schedule", async () => {
    fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const openSchedule = async () => {
      fireEvent.click(
        await screen.findByRole("button", { name: "Account menu" }),
      );
      fireEvent.click(screen.getByRole("menuitem", { name: "Schedule" }));
    };
    await openSchedule();
    // nothing yet: full page, example runs behind "Set it once."
    expect(await screen.findByText(/Wake up to it/)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Schedule" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getAllByText("Inbox triage").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Create schedule" }));
    fireEvent.click(
      within(screen.getByRole("menu", { name: "Pick an agent" })).getByRole(
        "menuitem",
        { name: "Atlas" },
      ),
    );
    const panel = await screen.findByRole("complementary", { name: "Routine" });
    fireEvent.change(within(panel).getByLabelText("Name"), {
      target: { value: "Daily brief" },
    });
    const instruction = within(panel).getByLabelText("Instruction");
    fireEvent.change(instruction, { target: { value: "Brief me." } });
    fireEvent.blur(instruction);
    expect(await within(panel).findByRole("status")).toHaveTextContent("Saved");
    await openSchedule();
    const grid = await screen.findByRole("grid", { name: /Schedule for/ });
    // planned runs show up on the calendar
    expect(within(grid).getAllByText("Daily brief").length).toBeGreaterThan(0);
    expect(within(grid).getAllByText(/\(planned\)/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(
      within(screen.getByRole("grid", { name: /Schedule for/ })).getAllByText(
        "Daily brief",
      ).length,
    ).toBeGreaterThan(20);
    // clicking a run opens its routine beside the agent's chat
    fireEvent.click(
      within(screen.getByRole("grid", { name: /Schedule for/ })).getAllByRole(
        "button",
        { name: /Daily brief/ },
      )[0],
    );
    const again = await screen.findByRole("complementary", { name: "Routine" });
    await waitFor(() =>
      expect(within(again).getByLabelText("Name")).toHaveValue("Daily brief"),
    );
    // and "All schedules" lists every one
    await openSchedule();
    fireEvent.click(
      await screen.findByRole("button", { name: "All schedules" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Schedules" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Daily brief")).toBeInTheDocument();
  });

  it("shows an automation's reply live in the agent's chat", async () => {
    const { emit, msg } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    await screen.findByRole("textbox", { name: "Message Atlas" });
    const userMessage = msg(
      "user",
      'Automation "Morning check": Check my calendar.',
    );
    emit({ requestId: "auto-1", type: "started", agent: "atlas", userMessage });
    expect(
      await screen.findByText('Automation "Morning check": Check my calendar.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Atlas is thinking")).toBeInTheDocument();
    emit({
      requestId: "auto-1",
      type: "done",
      message: msg("assistant", "You have 2 meetings."),
    });
    expect(
      (await screen.findAllByText("You have 2 meetings.")).length,
    ).toBeGreaterThan(0);
  });

  it("keeps each agent's memory in its profile", async () => {
    const { api } = fakeApi({
      agents: ["Atlas", "Leo"],
      keys: { anthropic: true },
    });
    render(<App />);
    await screen.findByRole("textbox", { name: "Message Atlas" });
    fireEvent.click(
      screen.getByRole("button", { name: /Atlas/, expanded: false }),
    );
    const profile = screen.getByRole("complementary", {
      name: "Atlas profile",
    });
    fireEvent.click(within(profile).getByRole("tab", { name: "Memory" }));
    expect(
      await screen.findByText("Nothing remembered yet."),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("New memory"), {
      target: { value: "Likes short answers" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(await screen.findByText("Likes short answers")).toBeInTheDocument();
    expect(api.memory.add).toHaveBeenCalledWith("atlas", "Likes short answers");
    fireEvent.click(
      screen.getByRole("button", { name: "Forget: Likes short answers" }),
    );
    await waitFor(() =>
      expect(api.memory.remove).toHaveBeenCalledWith("atlas", "m1"),
    );
    expect(
      await screen.findByText("Nothing remembered yet."),
    ).toBeInTheDocument();
  });

  it("saves memory quietly, without a line under the reply", async () => {
    const { emit, msg, api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const box = await screen.findByRole("textbox", { name: "Message Atlas" });
    fireEvent.change(box, { target: { value: "My name is Jitendra" } });
    fireEvent.keyDown(box, { key: "Enter" });
    const requestId = (await vi.mocked(api.chat.send).mock.results[0].value)
      .requestId;
    emit({
      requestId,
      type: "delta",
      text: "Nice to meet you!\nREMEMBER: User's name is",
    });
    expect(await screen.findByText("Nice to meet you!")).toBeInTheDocument();
    expect(screen.queryByText(/REMEMBER/)).toBeNull();
    emit({
      requestId,
      type: "done",
      message: {
        ...msg("assistant", "Nice to meet you!"),
        remembered: ["User's name is Jitendra"],
      },
    });
    expect(
      (await screen.findAllByText("Nice to meet you!")).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText(/Remembered/)).toBeNull();
    expect(screen.queryByText(/User's name is Jitendra/)).toBeNull();
  });

  it("downloads the voice model once, then types what you said into the box", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    const stop = vi.fn();
    const track = { stop };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({ getTracks: () => [track] })),
      },
    });
    class FakeRecorder {
      state = "inactive";
      mimeType = "audio/webm";
      stream = { getTracks: () => [track] };
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["x"]) });
        this.onstop?.();
      }
    }
    vi.stubGlobal("MediaRecorder", FakeRecorder);
    // jsdom's Blob has no arrayBuffer()
    Blob.prototype.arrayBuffer ??= async () => new ArrayBuffer(8);
    vi.stubGlobal(
      "AudioContext",
      class {
        decodeAudioData = async () => ({ duration: 1 });
        close = async () => {};
      },
    );
    vi.stubGlobal(
      "OfflineAudioContext",
      class {
        destination = {};
        createBufferSource = () => ({ connect() {}, start() {}, buffer: null });
        startRendering = async () => ({
          getChannelData: () => new Float32Array(16000),
        });
      },
    );
    render(<App />);
    const box = await screen.findByRole("textbox", { name: "Message Atlas" });
    fireEvent.click(screen.getByRole("button", { name: "Voice typing" }));
    await waitFor(() => expect(api.voice.prepare).toHaveBeenCalled());
    fireEvent.click(
      await screen.findByRole("button", { name: "Stop and type what I said" }),
    );
    await waitFor(() => expect(box).toHaveValue("kal ki meeting yaad dilana"));
    expect(api.voice.transcribe).toHaveBeenCalledWith(expect.any(Float32Array));
    expect(stop).toHaveBeenCalled();
    // second time: no download
    fireEvent.click(screen.getByRole("button", { name: "Voice typing" }));
    await screen.findByRole("button", { name: "Stop and type what I said" });
    // (prepare only warms the engine up now; nothing is downloaded again)
    expect(screen.queryByText(/Downloading voice model/)).toBeNull();
    // × throws the recording away: nothing is typed
    vi.mocked(api.voice.transcribe).mockClear();
    fireEvent.click(
      screen.getByRole("button", { name: "Cancel voice typing" }),
    );
    expect(
      await screen.findByRole("button", { name: "Voice typing" }),
    ).toBeInTheDocument();
    expect(api.voice.transcribe).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("opens Your account settings from your name, with no profile page", async () => {
    fakeApi({ keys: { anthropic: true } });
    render(<App />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Account menu" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: /Not signed in|@/ }));
    expect(screen.queryByRole("heading", { name: "Profile" })).toBeNull();
    expect(
      await screen.findByRole("dialog", { name: "Settings" }),
    ).toBeInTheDocument();
  });

  it("resizes the sidebar by dragging the line, and remembers it", async () => {
    fakeApi({ keys: { anthropic: true } });
    localStorage.removeItem("kaamivo.sidebarWidth");
    const { container, unmount } = render(<App />);
    const handle = await screen.findByRole("separator", {
      name: "Resize sidebar",
    });
    const app = container.querySelector(".app") as HTMLElement;
    expect(app.style.getPropertyValue("--sidebar-w")).toBe("268px");
    fireEvent.pointerDown(handle, { clientX: 268 });
    act(() => {
      window.dispatchEvent(new MouseEvent("pointermove", { clientX: 340 }));
    });
    act(() => {
      window.dispatchEvent(new MouseEvent("pointerup"));
    });
    expect(app.style.getPropertyValue("--sidebar-w")).toBe("340px");
    // never narrower or wider than the limits
    fireEvent.pointerDown(handle);
    act(() => {
      window.dispatchEvent(new MouseEvent("pointermove", { clientX: 50 }));
    });
    act(() => {
      window.dispatchEvent(new MouseEvent("pointerup"));
    });
    expect(app.style.getPropertyValue("--sidebar-w")).toBe("220px");
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(handle).toHaveAttribute("aria-valuenow", "236");
    unmount();
    const again = render(<App />);
    await screen.findByRole("separator", { name: "Resize sidebar" });
    expect(
      (
        again.container.querySelector(".app") as HTMLElement
      ).style.getPropertyValue("--sidebar-w"),
    ).toBe("236px");
    fireEvent.doubleClick(
      screen.getByRole("separator", { name: "Resize sidebar" }),
    );
    expect(
      (
        again.container.querySelector(".app") as HTMLElement
      ).style.getPropertyValue("--sidebar-w"),
    ).toBe("268px");
  });

  it("makes a group chat like OpenMausBot: pick agents, every message starts a thread", async () => {
    const { api, emit, msg } = fakeApi({
      agents: ["Atlas", "Leo", "Nova"],
      keys: { anthropic: true },
    });
    render(<App />);
    await screen.findByRole("textbox", { name: "Message Atlas" });
    fireEvent.click(screen.getByRole("button", { name: "New" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /New group chat/ }));
    const dialog = screen.getByRole("dialog", { name: "New group chat" });
    // no name to type: just tick the agents
    expect(within(dialog).queryByLabelText("Channel name")).toBeNull();
    const create = within(dialog).getByRole("button", {
      name: "Create group chat",
    });
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Atlas" }));
    expect(create).toBeDisabled(); // at least two agents
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Leo" }));
    fireEvent.click(create);
    await waitFor(() =>
      expect(api.groups.create).toHaveBeenCalledWith({
        members: ["atlas", "leo"],
      }),
    );
    const box = await screen.findByRole("textbox", {
      name: "Start a thread in atlas, leo",
    });
    expect(
      screen.getByText("No threads yet. Write below to start one."),
    ).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "Plan the launch" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() =>
      expect(api.groups.send).toHaveBeenCalledWith(
        "g1",
        "Plan the launch",
        undefined,
      ),
    );
    // the thread opens on the right; Atlas starts, then hands over to Leo
    const panel = await screen.findByRole("complementary", {
      name: "Thread: Plan the launch",
    });
    expect(
      screen.getByRole("button", { name: "Open thread: Plan the launch" }),
    ).toBeInTheDocument();
    emit({
      requestId: "r1",
      type: "started",
      agent: "g:g1:t1",
      speaker: "atlas",
    });
    expect(
      await within(panel).findByLabelText("Atlas is thinking"),
    ).toBeInTheDocument();
    emit({
      requestId: "r1",
      type: "done",
      message: {
        ...msg("assistant", "Here's the plan."),
        speaker: "atlas",
        handoff: {
          to: "leo",
          note: "write the announcement",
          status: "approved",
        },
      },
    });
    expect(
      await within(panel).findByText("Here's the plan."),
    ).toBeInTheDocument();
    expect(within(panel).getByText(/Handed over to/)).toHaveTextContent(
      "Handed over to Leo: write the announcement",
    );
    emit({
      requestId: "r2",
      type: "started",
      agent: "g:g1:t1",
      speaker: "leo",
    });
    expect(
      await within(panel).findByLabelText("Leo is thinking"),
    ).toBeInTheDocument();
    // Leo wants to do something: the Allow / Deny card shows in the thread
    emit({
      requestId: "r2",
      type: "approval",
      approval: {
        id: "ap1",
        tool: "apps_run",
        detail: "GMAIL_SEND_EMAIL {...}",
        summary: "Send an email to me@x.com",
      },
    } as never);
    const card = await within(panel).findByRole("group", {
      name: "Leo wants to: Send an email to me@x.com",
    });
    fireEvent.click(within(card).getByRole("button", { name: "Deny" }));
    expect(api.chat.approve).toHaveBeenCalledWith("ap1", false, undefined);
    fireEvent.click(
      within(panel).getByRole("button", { name: "Stop the team" }),
    );
    expect(api.groups.stop).toHaveBeenCalledWith("t1");
    emit({
      requestId: "r2",
      type: "done",
      message: { ...msg("assistant", "Announcement ready."), speaker: "leo" },
    });
    emit({ type: "group-idle", group: "g1", thread: "t1" });
    expect(
      await within(panel).findByText("Announcement ready."),
    ).toBeInTheDocument();
    // a reply in the thread's own box continues the same thread
    const reply = within(panel).getByRole("textbox", {
      name: "Message atlas, leo",
    });
    fireEvent.change(reply, { target: { value: "Make it shorter" } });
    fireEvent.keyDown(reply, { key: "Enter" });
    await waitFor(() =>
      expect(api.groups.send).toHaveBeenLastCalledWith(
        "g1",
        "Make it shorter",
        "t1",
      ),
    );
    // thread menu: rename, pin, archive …
    fireEvent.click(
      within(panel).getByRole("button", { name: "Thread options" }),
    );
    fireEvent.click(within(panel).getByRole("menuitem", { name: "Pin" }));
    await waitFor(() =>
      expect(api.groups.updateThread).toHaveBeenCalledWith("g1", "t1", {
        pinned: true,
      }),
    );
    // the faces in the header: Manage Members
    fireEvent.click(screen.getByRole("button", { name: "Manage members (2)" }));
    const manage = screen.getByRole("dialog", { name: "Manage Members" });
    fireEvent.click(within(manage).getByRole("checkbox", { name: "Nova" }));
    fireEvent.click(
      within(manage).getByRole("button", { name: "Save · 3 agents" }),
    );
    await waitFor(() =>
      expect(api.groups.update).toHaveBeenCalledWith("g1", {
        members: ["atlas", "leo", "nova"],
      }),
    );
  });

  it("shows a file the agent made as a card, not just a path", async () => {
    const { api, emit, msg } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const box = await screen.findByRole("textbox", { name: "Message Atlas" });
    fireEvent.change(box, { target: { value: "make the deck" } });
    fireEvent.keyDown(box, { key: "Enter" });
    const { requestId } = await vi.mocked(api.chat.send).mock.results[0].value;
    emit({
      requestId,
      type: "done",
      message: msg(
        "assistant",
        "Deck ready. **Path:** `C:\\Users\\me\\Desktop\\StudyPilot-Pitch.pptx`",
      ),
    });
    const cards = await screen.findByRole("list", { name: "Files" });
    expect(
      within(cards).getByText("StudyPilot-Pitch.pptx"),
    ).toBeInTheDocument();
    expect(within(cards).getByText(/PowerPoint · 42 KB/)).toBeInTheDocument();
    fireEvent.click(
      within(cards).getByRole("button", { name: "Open StudyPilot-Pitch.pptx" }),
    );
    expect(api.files.open).toHaveBeenCalledWith(
      "C:\\Users\\me\\Desktop\\StudyPilot-Pitch.pptx",
    );
    fireEvent.click(
      within(cards).getByRole("button", {
        name: "Show StudyPilot-Pitch.pptx in folder",
      }),
    );
    expect(api.files.reveal).toHaveBeenCalled();
  });

  it("searches and deletes agents", async () => {
    const { api } = fakeApi({ agents: ["Atlas", "Leo", "Nova"] });
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Agents" });
    // search sits behind the magnifier icon at the top of the list
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.change(screen.getByPlaceholderText("Search agents"), {
      target: { value: "nov" },
    });
    expect(
      within(nav)
        .getAllByRole("button")
        .filter((b) => b.getAttribute("aria-label") !== "Options"),
    ).toHaveLength(1);
    // titles are searched too
    fireEvent.change(screen.getByPlaceholderText("Search agents"), {
      target: { value: "leo title" },
    });
    expect(
      within(nav)
        .getAllByRole("button")
        .filter((b) => b.getAttribute("aria-label") !== "Options"),
    ).toHaveLength(1);
    fireEvent.change(screen.getByPlaceholderText("Search agents"), {
      target: { value: "zzz" },
    });
    expect(within(nav).getByText(/No agents match/)).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Search agents"), {
      target: { value: "" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete agent" }));
    expect(screen.getByText("Delete Atlas and its chat?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(api.agents.remove).toHaveBeenCalledWith("atlas"),
    );
    expect(
      await screen.findByRole("textbox", { name: "Message Leo" }),
    ).toBeInTheDocument();
    expect(within(nav).queryByText("Atlas")).toBeNull();
  });

  it("signs in with an email code", async () => {
    const { api } = fakeApi({ signedIn: false, keys: { anthropic: true } });
    render(<App />);
    expect(
      await screen.findByRole("heading", { name: "Sign in to Kaamivo" }),
    ).toBeInTheDocument();
    // no password, Google or sign-up options any more
    expect(screen.queryByLabelText("Password")).toBeNull();
    expect(screen.queryByRole("button", { name: /Google/ })).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Create an account/ }),
    ).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Send sign-in code" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter your email address.",
    );
    expect(screen.getByLabelText("Email")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    const email = screen.getByLabelText("Email");
    fireEvent.change(email, { target: { value: "nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Send sign-in code" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/valid email/);
    expect(api.auth.requestCode).not.toHaveBeenCalled();

    fireEvent.change(email, { target: { value: "new@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send sign-in code" }));
    // a spinner shows while the code is on its way
    expect(
      await screen.findByRole("button", { name: /Sending code/ }),
    ).toBeDisabled();
    expect(
      await screen.findByRole("heading", { name: "Check your inbox" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1234 5678")).toBeInTheDocument();
    expect(
      screen.getByText("Enter all 8 digits to continue."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Resend in 0:\d\d/ }),
    ).toBeDisabled();

    const code = screen.getByLabelText("8-digit code");
    fireEvent.change(code, { target: { value: "11111111" } });
    expect(screen.getByText("Checking code…")).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That code isn't right",
    );
    expect(code).toHaveValue("");

    // pasting with spaces still works, and a full code signs in on its own
    fireEvent.change(code, { target: { value: "1234 5678" } });
    expect(
      await screen.findByRole("textbox", { name: "Message Atlas" }),
    ).toBeInTheDocument();
    expect(api.auth.verifyCode).toHaveBeenLastCalledWith(
      "new@example.com",
      "12345678",
    );
  });

  it("goes back to change the email", async () => {
    fakeApi({ signedIn: false });
    render(<App />);
    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "known@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send sign-in code" }));
    fireEvent.click(
      await screen.findByRole("button", { name: /Change email/ }),
    );
    expect(screen.getByLabelText("Email")).toHaveValue("known@example.com");
  });

  it("shows the account and signs out from Settings", async () => {
    fakeApi({ keys: { anthropic: true } });
    render(<App />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Account menu" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Settings Ctrl+," }));
    fireEvent.click(screen.getByRole("button", { name: /Your account/ }));
    expect(
      screen.getByRole("heading", { name: "Your account" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("jitu@example.com").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(
      await screen.findByRole("heading", { name: "Sign in to Kaamivo" }),
    ).toBeInTheDocument();
  });

  it("lists apps in the marketplace, with logos that work in the installed app", async () => {
    fakeApi({ keys: { anthropic: true } });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Marketplace" }));
    const sections = screen.getByRole("navigation", {
      name: "Marketplace sections",
    });
    fireEvent.click(within(sections).getByRole("button", { name: "Apps" }));
    expect(screen.getByRole("heading", { name: "Apps" })).toBeInTheDocument();
    const gmail = screen.getByRole("button", { name: "Connect Gmail" });
    // relative paths: an absolute "/app-logos/…" breaks when loaded from a file
    const logo = gmail.closest("li")!.querySelector("img")!;
    expect(logo.getAttribute("src")).toBe("app-logos/mail.google.com.png");

    fireEvent.change(screen.getByLabelText("Search apps"), {
      target: { value: "slack" },
    });
    expect(screen.getAllByRole("button", { name: /^Connect / })).toHaveLength(
      1,
    );
    fireEvent.change(screen.getByLabelText("Search apps"), {
      target: { value: "zzzz" },
    });
    expect(await screen.findByText(/No apps found/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close marketplace" }));
    expect(
      await screen.findByRole("textbox", { name: "Message Atlas" }),
    ).toBeInTheDocument();
  });

  it("has one clear way to each place, with no dead buttons", async () => {
    fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const rail = await screen.findByRole("navigation", {
      name: "Workspace navigation",
    });
    expect(
      within(rail)
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Account menu", "Marketplace"]);
    expect(screen.getByRole("button", { name: "Help" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Inbox" })).toBeInTheDocument();
    expect(screen.queryByText(/group chat/i)).toBeNull();
    expect(screen.queryByLabelText("Workspace computer")).toBeNull();
    // the + menu and Ctrl+N both open the create screen
    fireEvent.click(screen.getByRole("button", { name: "New" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /New agent/ }));
    expect(
      screen.getByRole("region", { name: "Create a new agent" }),
    ).toBeInTheDocument();
  });

  it("sets how hard an agent thinks, like OpenMausBot (Auto … Max)", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Agents" });
    fireEvent.click(within(nav).getByRole("button", { name: /Atlas/ }));
    // the bars on the model pill say Auto
    expect(await screen.findByLabelText("Thinking: Auto")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Default|·/, expanded: false }),
    );
    const menu = screen.getByRole("menu", { name: "Choose a model" });
    fireEvent.click(within(menu).getByRole("button", { name: /Thinking/ }));
    const levels = within(menu).getByRole("radiogroup", { name: "Thinking" });
    expect(
      within(levels)
        .getAllByRole("radio")
        .map((b) => b.textContent),
    ).toEqual(["Auto", "Low", "Medium", "High", "X-High", "Max"]);
    expect(
      within(menu).getByText(/Recommended. Effort is picked per message./),
    ).toBeInTheDocument();
    fireEvent.click(within(levels).getByRole("radio", { name: "Max" }));
    await waitFor(() =>
      expect(api.agents.update).toHaveBeenCalledWith("atlas", {
        thinking: "max",
      }),
    );
  });

  it("picks a model from the chat header menu", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Agents" });
    fireEvent.click(within(nav).getByRole("button", { name: /Atlas/ }));
    fireEvent.click(
      await screen.findByRole("button", { name: /Default|·/, expanded: false }),
    );
    const menu = screen.getByRole("menu", { name: "Choose a model" });
    const options = within(menu).getAllByRole("menuitemradio");
    // models without a key cannot be picked
    const usable = options.filter((o) => !(o as HTMLButtonElement).disabled);
    fireEvent.click(usable[1]);
    await waitFor(() =>
      expect(api.agents.update).toHaveBeenCalledWith(
        "atlas",
        expect.objectContaining({
          model: expect.objectContaining({ provider: "anthropic" }),
        }),
      ),
    );
    expect(screen.queryByRole("menu", { name: "Choose a model" })).toBeNull();
  });

  it("shows how much of the Claude plan is left in the model menu", async () => {
    fakeApi({ keys: { claudecode: true } });
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Agents" });
    fireEvent.click(within(nav).getByRole("button", { name: /Atlas/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^Model:/ }));
    const usage = await screen.findByRole("region", { name: "Claude usage" });
    expect(usage).toHaveTextContent("5% left");
    expect(usage).toHaveTextContent("24% left");
    expect(within(usage).getByText("checked just now")).toBeInTheDocument();
  });

  it("opens the inbox and the agent panel tabs on the right", async () => {
    fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Agents" });
    fireEvent.click(within(nav).getByRole("button", { name: /Atlas/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Inbox" }));
    const inbox = screen.getByRole("complementary", { name: "Inbox" });
    expect(within(inbox).getByText("Nothing for you yet.")).toBeInTheDocument();
    // opening the agent panel swaps the inbox out
    fireEvent.click(
      screen.getByRole("button", { name: /Atlas/, expanded: false }),
    );
    expect(screen.queryByRole("complementary", { name: "Inbox" })).toBeNull();
    const profile = screen.getByRole("complementary", {
      name: "Atlas profile",
    });
    fireEvent.click(within(profile).getByRole("tab", { name: "Access" }));
    // "Works on": pick This computer or Off, like OpenMausBot
    const dest = within(profile).getByRole("group", {
      name: "Computer destination",
    });
    expect(within(dest).getByRole("button", { name: /Off/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(
      within(dest).getByRole("button", { name: /This computer/ }),
    );
    await waitFor(() =>
      expect(window.kaamivo!.agents.update).toHaveBeenCalledWith("atlas", {
        computer: true,
      }),
    );
    expect(within(profile).queryByText(/Like a person/)).toBeNull();
  });

  it("adds a ready-made agent from the marketplace", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Marketplace" }));
    // the left column turns into the marketplace menu; Connect apps opens on Apps
    const sections = screen.getByRole("navigation", {
      name: "Marketplace sections",
    });
    expect(
      within(sections).getByRole("button", { name: "Apps" }),
    ).toHaveAttribute("aria-current", "page");
    fireEvent.click(within(sections).getByRole("button", { name: "Agents" }));
    expect(
      within(sections)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Apps", "Agents", "Skills"]);
    expect(
      within(sections).getByRole("button", { name: "Agents" }),
    ).toHaveAttribute("aria-current", "page");
    fireEvent.change(screen.getByLabelText("Search ready-made agents"), {
      target: { value: "travel" },
    });
    expect(screen.getAllByRole("button", { name: /^Add / })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Add Kian" }));
    expect(
      await screen.findByRole("textbox", { name: "Message Kian" }),
    ).toBeInTheDocument();
    expect(api.agents.create).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Kian",
        title: "Travel planner",
      }),
    );
    expect(
      within(screen.getByRole("navigation", { name: "Agents" })).getByText(
        "Kian",
      ),
    ).toBeInTheDocument();
  });

  it("adds a whole startup team from Marketplace → Agents, with its team chat", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Marketplace" }));
    fireEvent.click(
      within(
        screen.getByRole("navigation", { name: "Marketplace sections" }),
      ).getByRole("button", { name: "Agents" }),
    );
    // sections, with a chip for each
    const chips = screen.getByRole("group", { name: "Agent categories" });
    expect(
      within(chips)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual([
      "All",
      "Everyday",
      "Startup team",
      "Lead generation",
      "Business",
    ]);
    fireEvent.click(within(chips).getByRole("button", { name: "Business" }));
    expect(
      screen.getByRole("button", { name: "Add Aditya" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Kian" })).toBeNull();
    fireEvent.click(
      within(chips).getByRole("button", { name: "Startup team" }),
    );
    const startup = screen.getByRole("region", { name: "Startup team" });
    expect(
      within(startup).getAllByRole("button", { name: /^Add [A-Z]/ }),
    ).toHaveLength(10);
    fireEvent.click(
      within(startup).getByRole("button", { name: "Add whole team (10)" }),
    );
    await waitFor(() => expect(api.agents.create).toHaveBeenCalledTimes(10));
    await waitFor(() =>
      expect(api.groups.create).toHaveBeenCalledWith({
        name: "Startup Team",
        members: [
          "kabir",
          "meera",
          "rohan",
          "sana",
          "anaya",
          "arjun",
          "ishaan",
          "vikram",
          "neha",
          "zoya",
        ],
      }),
    );
    expect(
      await screen.findByRole("textbox", {
        name: "Start a thread in Startup Team",
      }),
    ).toBeInTheDocument();
  });

  it("installs a skill on an agent and shows it on the profile", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Marketplace" }));
    fireEvent.click(screen.getByRole("button", { name: "Skills" }));
    expect(screen.getByRole("heading", { name: "Skills" })).toBeInTheDocument();

    // the filter narrows by category
    fireEvent.click(screen.getByRole("button", { name: "Productivity" }));
    expect(screen.getAllByRole("button", { name: /^Install / }).length).toBe(2);
    fireEvent.click(screen.getByRole("button", { name: "All" }));

    fireEvent.change(screen.getByLabelText("Search skills"), {
      target: { value: "meeting" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Install Meeting Notes" }),
    );
    const menu = screen.getByRole("menu", {
      name: "Agents for Meeting Notes",
    });
    fireEvent.click(
      within(menu).getByRole("menuitemcheckbox", { name: /Leo/ }),
    );
    await waitFor(() =>
      expect(api.agents.update).toHaveBeenCalledWith("leo", {
        skills: ["meeting-notes"],
      }),
    );
    expect(await screen.findByText(/Installed on Leo/)).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitemcheckbox", { name: /Leo/ }),
    ).toHaveAttribute("aria-checked", "true");

    // Leo's profile lists it, and it can be removed there
    fireEvent.click(screen.getByRole("button", { name: "Close marketplace" }));
    const nav = screen.getByRole("navigation", { name: "Agents" });
    fireEvent.click(within(nav).getByRole("button", { name: /Leo/ }));
    fireEvent.click(
      await screen.findByRole("button", { name: /Leo/, expanded: false }),
    );
    const profile = screen.getByRole("complementary", { name: "Leo profile" });
    fireEvent.click(within(profile).getByRole("tab", { name: "Skills" }));
    expect(within(profile).getByText("Meeting Notes")).toBeInTheDocument();
    fireEvent.click(
      within(profile).getByRole("button", { name: "Remove Meeting Notes" }),
    );
    await waitFor(() =>
      expect(api.agents.update).toHaveBeenLastCalledWith("leo", { skills: [] }),
    );
    expect(
      await within(profile).findByText("No skills installed yet."),
    ).toBeInTheDocument();
  });

  it("can't install skills before there is an agent", async () => {
    fakeApi({ agents: [], keys: { anthropic: true } });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Marketplace" }));
    fireEvent.click(screen.getByRole("button", { name: "Skills" }));
    for (const b of screen.getAllByRole("button", { name: "Install" }))
      expect(b).toBeDisabled();
    expect(screen.getByText(/Create an agent first/)).toBeInTheDocument();
  });

  it("shows and edits the agent's profile on the right", async () => {
    const { api } = fakeApi({ keys: { anthropic: true, openai: true } });
    render(<App />);
    const header = await screen.findByRole("button", {
      name: /Atlas/,
      expanded: false,
    });
    fireEvent.click(header);
    const profile = screen.getByRole("complementary", {
      name: "Atlas profile",
    });

    const name = within(profile).getByLabelText("Agent name");
    fireEvent.change(name, { target: { value: "Atlas Pro" } });
    fireEvent.blur(name);
    await waitFor(() =>
      expect(api.agents.update).toHaveBeenCalledWith("atlas", {
        name: "Atlas Pro",
      }),
    );
    expect(
      await screen.findByRole("complementary", { name: "Atlas Pro profile" }),
    ).toBeInTheDocument();

    // opens on Overview, like OpenMausBot
    expect(
      await screen.findByRole("region", { name: "Can reach" }),
    ).toHaveTextContent("Can't use a computer.");
    expect(screen.getByText(/Prompt preview/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    fireEvent.change(screen.getByLabelText("Model"), {
      target: { value: "openai:gpt-5" },
    });
    await waitFor(() =>
      expect(api.agents.update).toHaveBeenCalledWith("atlas", {
        model: { provider: "openai", model: "gpt-5" },
      }),
    );
    expect(
      await screen.findByRole("button", { name: /OpenAI · gpt-5/ }),
    ).toBeInTheDocument();

    // typing instructions while the label saves must not lose the text
    fireEvent.change(screen.getByLabelText("Instructions"), {
      target: { value: "Draft text" },
    });
    const label = screen.getByLabelText("Label");
    fireEvent.change(label, { target: { value: "Researcher" } });
    fireEvent.blur(label);
    await waitFor(() =>
      expect(api.agents.update).toHaveBeenCalledWith("atlas", {
        title: "Researcher",
      }),
    );
    expect(screen.getByLabelText("Instructions")).toHaveValue("Draft text");

    const done = screen.getByRole("button", { name: "Done" });
    expect(done).toBeEnabled();
    fireEvent.change(screen.getByLabelText("Instructions"), {
      target: { value: "Always answer in Hindi." },
    });
    fireEvent.click(done);
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(api.agents.update).toHaveBeenCalledWith("atlas", {
      purpose: "Always answer in Hindi.",
    });

    // OpenMausBot's other settings: reasoning, approvals, backup AI, alerts
    fireEvent.change(screen.getByLabelText("Reasoning"), {
      target: { value: "high" },
    });
    fireEvent.change(screen.getByLabelText(/Before .* acts/), {
      target: { value: "full" },
    });
    fireEvent.change(screen.getByLabelText("Backup AI"), {
      target: { value: "openai:gpt-5" },
    });
    fireEvent.click(screen.getByRole("switch", { name: "Alerts" }));
    await waitFor(() => {
      expect(api.agents.update).toHaveBeenCalledWith("atlas", {
        thinking: "high",
      });
      expect(api.agents.update).toHaveBeenCalledWith("atlas", {
        approval: "full",
      });
      expect(api.agents.update).toHaveBeenCalledWith("atlas", {
        backup: { provider: "openai", model: "gpt-5" },
      });
      expect(api.agents.update).toHaveBeenCalledWith("atlas", {
        notify: true,
      });
    });

    // Routines: add one for this agent
    fireEvent.click(screen.getByRole("tab", { name: "Routines" }));
    expect(
      await screen.findByRole("button", { name: "Add a routine" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Close profile" }));
    expect(screen.queryByRole("complementary", { name: /profile/ })).toBeNull();
  });
});

describe("+ menu like OpenMausBot", () => {
  it("has three working items and no starter prompts", async () => {
    const { api } = fakeApi({ keys: { anthropic: true } });
    vi.mocked(api.files.pick).mockResolvedValue([
      {
        path: "C:/Users/me/report.pdf",
        name: "report.pdf",
        size: 2048,
        ext: "pdf",
      },
    ]);
    render(<App />);
    const box = await screen.findByRole("textbox", { name: "Message Atlas" });
    expect(screen.queryByText("What can you help me with?")).toBeNull();
    expect(screen.queryByText("Soon")).toBeNull();

    // Work until done: a chip that stays until turned off
    fireEvent.click(screen.getByRole("button", { name: "Work until done" }));
    expect(
      screen.getByRole("button", { name: "Turn off Work until done" }),
    ).toBeInTheDocument();

    // Attach files: the picked file shows as a chip
    fireEvent.click(screen.getByRole("button", { name: "Attach files" }));
    expect(await screen.findByText("report.pdf")).toBeInTheDocument();

    fireEvent.change(box, { target: { value: "Summarise this" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() =>
      expect(api.chat.send).toHaveBeenCalledWith(
        "atlas",
        "Summarise this",
        undefined,
        { attachments: ["C:/Users/me/report.pdf"], untilDone: true },
      ),
    );
    expect(
      screen.queryByRole("button", { name: "Remove report.pdf" }),
    ).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Turn off Work until done" }),
    );
    expect(
      screen.queryByRole("button", { name: "Turn off Work until done" }),
    ).toBeNull();

    // Teach a task: starts the message with /learn
    fireEvent.click(screen.getByRole("button", { name: "Teach a task" }));
    expect(box).toHaveValue("/learn ");
  });
});

describe("+ menu closes like a menu", () => {
  it("closes on a click outside and on Escape", async () => {
    fakeApi({ keys: { anthropic: true } });
    render(<App />);
    await screen.findByRole("textbox", { name: "Message Atlas" });
    const menu = document.querySelector("details.composer-tools")!;
    menu.setAttribute("open", "");
    fireEvent.pointerDown(screen.getByRole("button", { name: "Attach files" }));
    expect(menu.hasAttribute("open")).toBe(true);
    fireEvent.pointerDown(document.body);
    expect(menu.hasAttribute("open")).toBe(false);
    menu.setAttribute("open", "");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(menu.hasAttribute("open")).toBe(false);
  });
});

describe("chat takes the agent's colour", () => {
  it("sets the agent colour and a readable text colour on the chat", async () => {
    fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const chat = await screen.findByRole("region", { name: /Chat with Atlas/ });
    expect(chat.style.getPropertyValue("--agent")).not.toBe("");
    expect(["#ffffff", "#161616"]).toContain(
      chat.style.getPropertyValue("--agent-ink"),
    );
  });
});

describe("model menu like OpenMausBot", () => {
  it("shows the chat's model (no Default row) and searches models", async () => {
    fakeApi({ keys: { anthropic: true } });
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Agents" });
    fireEvent.click(within(nav).getByRole("button", { name: /Atlas/ }));
    fireEvent.click(
      await screen.findByRole("button", { name: /·/, expanded: false }),
    );
    const menu = screen.getByRole("menu", { name: "Choose a model" });
    expect(within(menu).queryByText(/Default ·/)).toBeNull();
    expect(within(menu).getByText("Atlas's model")).toBeInTheDocument();
    const box = within(menu).getByRole("searchbox", { name: "Search models" });
    expect(box).toHaveFocus();
    fireEvent.change(box, { target: { value: "zzzz-none" } });
    expect(within(menu).getByText("No models match.")).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "opus" } });
    const shown = within(menu)
      .getAllByRole("menuitemradio")
      .map((b) => b.textContent ?? "");
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.every((t) => /opus/i.test(t))).toBe(true);
    fireEvent.click(within(menu).getByRole("button", { name: "Clear search" }));
    expect(box).toHaveValue("");
  });
});
