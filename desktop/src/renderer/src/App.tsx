import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Agent, AgentId, NewAgent } from "@shared/agents";
import { providers } from "@shared/models";
import { applyLiveModels } from "./liveModels";
import type {
  SendOptions,
  Approval,
  ChatMessage,
  Step,
  AccountsStatus,
  KeyStatus,
  Settings,
  StreamEvent,
  Group,
  ThreadSummary,
} from "@shared/types";
import { api } from "./api";
import ChatView from "./ChatView";
import Login, { Loading } from "./Login";
import NewAgentView from "./NewAgentView";
import SettingsView, {
  SettingsNav,
  applySidebarColor,
  readSidebarColor,
  type SettingsTab,
} from "./SettingsView";
import Sidebar from "./Sidebar";
import NavigationRail from "./NavigationRail";
import AgentProfile from "./AgentProfile";
import AppsView from "./AppsView";
import type { MarketTab } from "./MarketplaceNav";
import Welcome from "./Welcome";
import SchedulePage from "./SchedulePage";
import RoutinePanel from "./RoutinePanel";
import ChannelView from "./ChannelView";
import NewGroupDialog from "./NewGroupDialog";
import SidebarResizer, { useSidebarWidth } from "./SidebarResizer";
import InboxPanel, { inboxItems } from "./InboxPanel";

export type Live = {
  requestId: string;
  text: string;
  steps?: Step[];
  /** team chats: whose turn it is */
  speaker?: AgentId;
};

const LAST_CHAT = "kaamivo.lastChat";

type LastChat = { agent?: string | null; group?: string | null };

/** The chat (agent or team) that was open when the app was last closed. */
function lastChat(): LastChat {
  try {
    const raw = JSON.parse(localStorage.getItem(LAST_CHAT) ?? "{}");
    return raw && typeof raw === "object" ? (raw as LastChat) : {};
  } catch {
    return {};
  }
}

function saveLastChat(last: LastChat) {
  try {
    localStorage.setItem(LAST_CHAT, JSON.stringify(last));
  } catch {
    // storage full or blocked: just start on the first chat next time
  }
}

export default function App() {
  if (!window.kaamivo) {
    return (
      <main style={{ maxWidth: 520, margin: "15vh auto", padding: 24 }}>
        <h1>Open Kaamivo on your desktop</h1>
        <p>
          This page connects to the Kaamivo desktop app. Launch the app to use
          your agents, settings and chats.
        </p>
        <a href="http://127.0.0.1:5173/">Go to the Kaamivo website</a>
      </main>
    );
  }
  return <DesktopApp />;
}

function DesktopApp() {
  const [sidebarWidth, setSidebarWidth] = useSidebarWidth();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [keys, setKeys] = useState<KeyStatus | null>(null);
  const [agents, setAgents] = useState<Agent[] | null>(null);
  // the latest agents, for event listeners set up once
  const agentsRef = useRef<Agent[] | null>(null);
  agentsRef.current = agents;
  const [view, setView] = useState<
    "chat" | "settings" | "new" | "apps" | "schedule"
  >("chat");
  const [active, setActive] = useState<AgentId | null>(null);
  // team chats ("channels")
  const [groups, setGroups] = useState<Group[]>([]);
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [groupsLoaded, setGroupsLoaded] = useState(false);
  // the thread open on the right of a channel, and each channel's threads
  const [activeThread, setActiveThread] = useState<string | null>(null);
  const [threadLists, setThreadLists] = useState<
    Record<string, ThreadSummary[]>
  >({});
  const refreshThreads = useCallback((gid: string) => {
    void api()
      .groups.threads(gid)
      .then((list) => setThreadLists((t) => ({ ...t, [gid]: list })));
  }, []);
  const [newGroup, setNewGroup] = useState(false);
  const [marketTab, setMarketTab] = useState<MarketTab>("agents");
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("computer");
  const openSettings = useCallback((tab: SettingsTab = "computer") => {
    setSettingsTab(tab);
    setView("settings");
  }, []);
  useEffect(() => applySidebarColor(readSidebarColor()), []);
  const [profileOpen, setProfileOpen] = useState(false);
  // Schedule → Create schedule / a run: the Routine panel beside that agent's chat
  const [routine, setRoutine] = useState<{
    agentId: AgentId;
    id: string | null;
  } | null>(null);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [histories, setHistories] = useState<
    Partial<Record<AgentId, ChatMessage[]>>
  >({});
  const [live, setLive] = useState<Partial<Record<AgentId, Live>>>({});
  const [unread, setUnread] = useState<Set<AgentId>>(new Set());
  const [approvals, setApprovals] = useState<
    Partial<Record<AgentId, Approval[]>>
  >({});
  const requests = useRef(new Map<string, AgentId>());
  const helpRef = useRef<HTMLDialogElement>(null);
  const activeRef = useRef<string | null>(active);
  activeRef.current = activeGroup ? `g:${activeGroup}` : active;
  const refreshRef = useRef(refreshThreads);
  refreshRef.current = refreshThreads;

  // Escape closes the Settings dialog
  useEffect(() => {
    if (view !== "settings") return;
    const escape = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.key === "Escape" && !target?.closest("dialog")) setView("chat");
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [view]);

  // Ctrl+, opens Settings, as the account menu shows
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.ctrlKey &&
        !event.shiftKey &&
        !event.altKey &&
        event.key === ","
      ) {
        event.preventDefault();
        openSettings();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [openSettings]);

  useEffect(() => {
    void api().settings.get().then(setSettings);
    // models found on this PC (Ollama, LM Studio) fill the model lists
    void Promise.all([
      api().keys.status(),
      api()
        .keys.accounts()
        .catch(() => ({}) as AccountsStatus),
    ]).then(([nextKeys, found]) => {
      applyLiveModels(found);
      setKeys(nextKeys);
    });
    void api()
      .agents.list()
      .then(async (list) => {
        // load every chat up front so the sidebar can show the latest message
        const all = await Promise.all(
          list.map((a) => api().chat.history(a.id)),
        );
        setHistories(Object.fromEntries(list.map((a, i) => [a.id, all[i]])));
        setAgents(list);
        // reopen the chat that was open when the app was closed
        const last = lastChat().agent;
        setActive(
          list.some((a) => a.id === last) ? last! : (list[0]?.id ?? null),
        );
        if (!list.length) setView("new");
      });
  }, []);

  useEffect(() => {
    void api()
      .groups.list()
      .then((list) => {
        setGroups(list);
        for (const g of list) refreshRef.current(g.id);
        const last = lastChat().group;
        if (list.some((g) => g.id === last && !g.everyone))
          setActiveGroup(last!);
        setGroupsLoaded(true);
      });
  }, []);

  // remember which chat is open, so the app reopens it next time
  useEffect(() => {
    if (agents && groupsLoaded)
      saveLastChat({ agent: active, group: activeGroup });
  }, [agents, groupsLoaded, active, activeGroup]);

  useEffect(
    () =>
      api().chat.onEvent((event: StreamEvent) => {
        // an automation started a reply: follow it like our own
        if (event.type === "started") {
          requests.current.set(event.requestId, event.agent);
          const first = event.userMessage;
          if (first)
            setHistories((h) => ({
              ...h,
              [event.agent]: [...(h[event.agent] ?? []), first],
            }));
          setLive((l) => ({
            ...l,
            [event.agent]: {
              requestId: event.requestId,
              text: "",
              ...(event.speaker ? { speaker: event.speaker } : {}),
            },
          }));
          return;
        }
        // a team chat finished handing over
        if (event.type === "group-idle") {
          setLive((l) => {
            const next = { ...l };
            delete next[`g:${event.group}:${event.thread}`];
            return next;
          });
          refreshRef.current(event.group);
          return;
        }
        // a schedule had nothing to report: its messages leave the chat
        if (event.type === "removed") {
          setHistories((h) => ({
            ...h,
            [event.agent]: (h[event.agent] ?? []).filter(
              (m) => !event.ids.includes(m.id),
            ),
          }));
          return;
        }
        const agent = requests.current.get(event.requestId);
        if (!agent) return;
        if (event.type === "approval") {
          setApprovals((all) => ({
            ...all,
            [agent]: [...(all[agent] ?? []), event.approval],
          }));
          return;
        }
        if (event.type === "approval-done") {
          setApprovals((all) => ({
            ...all,
            [agent]: (all[agent] ?? []).filter((a) => a.id !== event.id),
          }));
          return;
        }
        if (event.type === "step") {
          setLive((l) => {
            const cur = l[agent];
            if (!cur) return l;
            const steps = [...(cur.steps ?? [])];
            const at = steps.findIndex((s) => s.id === event.step.id);
            if (at >= 0)
              steps[at] = {
                ...steps[at],
                status: event.step.status,
                label: event.step.label || steps[at].label,
              };
            else steps.push(event.step);
            return { ...l, [agent]: { ...cur, steps } };
          });
          return;
        }
        if (event.type === "delta") {
          setLive((l) => ({
            ...l,
            [agent]: {
              ...l[agent],
              requestId: event.requestId,
              text: (l[agent]?.text ?? "") + event.text,
            } as Live,
          }));
          return;
        }
        requests.current.delete(event.requestId);
        setApprovals((all) => ({ ...all, [agent]: [] }));
        setLive((l) => {
          const next = { ...l };
          delete next[agent];
          return next;
        });
        setHistories((h) => ({
          ...h,
          [agent]: [...(h[agent] ?? []), event.message],
        }));
        if (agent.startsWith("g:")) {
          const gid = agent.split(":")[1];
          refreshRef.current(gid);
          if (`g:${gid}` !== activeRef.current)
            setUnread((u) => new Set(u).add(`g:${gid}`));
        } else {
          if (agent !== activeRef.current)
            setUnread((u) => new Set(u).add(agent));
          // Alerts: a desktop notification while Kaamivo is in the background
          const who = agentsRef.current?.find((a) => a.id === agent);
          if (
            who?.notify &&
            !document.hasFocus() &&
            typeof Notification !== "undefined"
          )
            new Notification(`${who.name} replied`, {
              body: event.message.text.replace(/[*_`#>]/g, "").slice(0, 140),
              silent: false,
            });
        }
      }),
    [],
  );

  const track = useCallback(
    (agent: AgentId, requestId: string, userMessage: ChatMessage) => {
      requests.current.set(requestId, agent);
      setHistories((h) => ({
        ...h,
        [agent]: [...(h[agent] ?? []), userMessage],
      }));
      setLive((l) => ({ ...l, [agent]: { requestId, text: "" } }));
    },
    [],
  );

  const send = useCallback(
    async (agent: AgentId, text: string, options?: SendOptions) => {
      const { requestId, userMessage } = await api().chat.send(
        agent,
        text,
        undefined,
        options,
      );
      track(agent, requestId, userMessage);
    },
    [track],
  );

  const choose = (agent: AgentId) => {
    setActiveGroup(null);
    setActive(agent);
    setView("chat");
    setUnread((u) => {
      const next = new Set(u);
      next.delete(agent);
      return next;
    });
  };

  const created = (agent: Agent) => {
    setAgents((list) => [...(list ?? []), agent]);
    setHistories((h) => ({ ...h, [agent.id]: [] }));
    choose(agent.id);
    // the new agent's hello, saved when it was created
    void api()
      .chat.history(agent.id)
      .then((list) => setHistories((h) => ({ ...h, [agent.id]: list })));
  };

  const removed = async (id: AgentId) => {
    const list = await api().agents.remove(id);
    setAgents(list);
    setHistories((h) => {
      const next = { ...h };
      delete next[id];
      return next;
    });
    const nextActive = list[0]?.id ?? null;
    setActive(nextActive);
    setView(nextActive ? "chat" : "new");
  };

  if (!settings || !keys || !agents)
    return (
      <div className="boot">
        <Loading label="Starting Kaamivo…" />
      </div>
    );

  if (!settings.account) return <Login onSignedIn={setSettings} />;

  if (!settings.onboarded)
    return (
      <Welcome
        keys={keys}
        onKeys={setKeys}
        onDone={async () => {
          // if the only key added is for another provider, default to that provider
          const withKey = providers.find((p) => keys[p.id]);
          const patch: Partial<Settings> = { onboarded: true };
          if (withKey && !keys[settings.defaultModel.provider])
            patch.defaultModel = {
              provider: withKey.id,
              model: withKey.models[0],
            };
          setSettings(await api().settings.update(patch));
        }}
      />
    );

  const activeAgent = agents.find((a) => a.id === active);
  const routineHere = !!routine && routine.agentId === activeAgent?.id;
  const activeGroupObj = groups.find((g) => g.id === activeGroup);
  const openGroup = (id: string) => {
    setActiveGroup(id);
    setActiveThread(null);
    refreshThreads(id);
    setView("chat");
    setProfileOpen(false);
    setInboxOpen(false);
    setRoutine(null);
    const key = `g:${id}`;
    setUnread((u) => {
      const next = new Set(u);
      next.delete(key);
      return next;
    });
  };
  const openThread = (gid: string, tid: string | null) => {
    setActiveThread(tid);
    if (!tid) return;
    const key = `g:${gid}:${tid}`;
    void api()
      .groups.history(gid, tid)
      .then((list) => setHistories((h) => ({ ...h, [key]: list })));
  };
  const inbox = inboxItems(agents, histories, unread);
  const updateAgent = async (id: AgentId, patch: Partial<NewAgent>) => {
    const next = await api().agents.update(id, patch);
    setAgents((list) => (list ?? []).map((a) => (a.id === next.id ? next : a)));
  };
  const navigation = (
    <NavigationRail
      appsOpen={view === "apps"}
      onApps={() => {
        setMarketTab("apps");
        setView("apps");
      }}
      account={settings.account}
      settingsOpen={view === "settings"}
      onSettings={() => openSettings()}
      onHelp={() => helpRef.current?.showModal()}
      onSchedule={() => setView("schedule")}
      onProfile={() => openSettings("account")}
    />
  );

  return (
    <div
      className="app"
      style={{ "--sidebar-w": `${sidebarWidth}px` } as CSSProperties}
    >
      <SidebarResizer width={sidebarWidth} onResize={setSidebarWidth} />
      <div className="titlebar">
        <span className="titlebar-name">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="5" width="16" height="11" rx="2" />
            <path d="M2.5 19h19" />
          </svg>
          This computer
        </span>
        <div className="titlebar-actions">
          <button
            type="button"
            aria-label="Help"
            title="Help"
            onClick={() => helpRef.current?.showModal()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .7-1.5 1-1.5 2M12 16h.01" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Open settings"
            title="Settings (Ctrl+,)"
            onClick={() => openSettings()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M10 2h4l.6 3 1.6.9 2.9-1 2 3.4-2.3 2v1.8l2.3 2-2 3.4-2.9-1-1.6.9-.6 3h-4l-.6-3-1.6-.9-2.9 1-2-3.4 2.3-2v-1.8l-2.3-2 2-3.4 2.9 1 1.6-.9Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          </button>
        </div>
      </div>
      <dialog
        ref={helpRef}
        className="rail-help"
        aria-labelledby="rail-help-title"
      >
        <h2 id="rail-help-title">Kaamivo help</h2>
        <p>
          Create an agent with the + button (or Ctrl+N), then pick it in the
          list to start chatting.
        </p>
        <p>
          Open your account (bottom left) to manage your AI provider keys and
          models. Use Connect apps to add apps, agents and skills.
        </p>
        <form method="dialog">
          <button type="submit">Close</button>
        </form>
      </dialog>
      {newGroup && (
        <NewGroupDialog
          agents={agents}
          onClose={() => setNewGroup(false)}
          onCreated={(g) => {
            setNewGroup(false);
            setGroups((list) => [...list, g]);
            openGroup(g.id);
          }}
        />
      )}
      <Sidebar
        agents={agents}
        active={
          (view === "chat" || view === "apps" || view === "settings") &&
          !activeGroup
            ? active
            : null
        }
        histories={histories}
        live={live}
        unread={unread}
        onChoose={choose}
        groups={groups}
        groupPreviews={Object.fromEntries(
          Object.entries(threadLists).map(([gid, list]) => [
            gid,
            list.at(-1)?.title ?? "",
          ]),
        )}
        activeGroup={view === "chat" ? activeGroup : null}
        onChooseGroup={openGroup}
        onNewThread={(gid) => openGroup(gid)}
        onNewGroup={() => setNewGroup(true)}
        creating={view === "new"}
        onNew={() => setView("new")}
        inboxActive={inboxOpen}
        inboxCount={inbox.length}
        onInbox={() => {
          if (view !== "chat" && view !== "new")
            setView(activeAgent ? "chat" : "new");
          setProfileOpen(false);
          // the Inbox sits beside an agent's chat: leave a team chat for it
          if (activeGroup && activeAgent) {
            setActiveGroup(null);
            setActiveThread(null);
            setInboxOpen(true);
            return;
          }
          setInboxOpen((open) => !open);
        }}
        defaultProvider={settings.defaultModel.provider}
        defaultModel={settings.defaultModel}
        onRename={(id, name) => updateAgent(id, { name })}
        onToggleUnread={(id) =>
          setUnread((u) => {
            const next = new Set(u);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
          })
        }
        onDelete={(id) => void removed(id)}
        onTemplates={() => {
          setMarketTab("agents");
          setView("apps");
        }}
        footer={navigation}
      />
      <main className="main">
        {view === "apps" && (
          <div
            className="market-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget)
                setView(activeAgent ? "chat" : "new");
            }}
          >
            <AppsView
              tab={marketTab}
              onTab={setMarketTab}
              agents={agents}
              onToggleSkill={async (agentId, skillId, on) => {
                const agent = agents.find((a) => a.id === agentId);
                if (!agent) return;
                const current = agent.skills ?? [];
                const next = await api().agents.update(agentId, {
                  skills: on
                    ? [...current, skillId]
                    : current.filter((id) => id !== skillId),
                });
                setAgents((list) =>
                  (list ?? []).map((a) => (a.id === next.id ? next : a)),
                );
              }}
              onClose={() => setView(activeAgent ? "chat" : "new")}
              onAddAgent={async (input) =>
                created(await api().agents.create(input))
              }
              onAddTeam={async (team, list) => {
                // teammates you already have are reused, not added twice;
                // the rest are made one by one, then a team chat for all
                const have = agents ?? [];
                const members: Agent[] = [];
                const made: Agent[] = [];
                for (const input of list) {
                  const same = have.find(
                    (a) => a.name === input.name && a.title === input.title,
                  );
                  if (same) members.push(same);
                  else {
                    const a = await api().agents.create(input);
                    made.push(a);
                    members.push(a);
                  }
                }
                if (made.length) setAgents((all) => [...(all ?? []), ...made]);
                const ids = members
                  .map((a) => a.id)
                  .sort()
                  .join(",");
                const old = groups.find(
                  (g) => [...g.members].sort().join(",") === ids,
                );
                if (old) return openGroup(old.id);
                const g = await api().groups.create({
                  name: team,
                  members: members.map((a) => a.id),
                });
                setGroups((gs) => [...gs, g]);
                openGroup(g.id);
              }}
            />
          </div>
        )}
        {view === "settings" && (
          <div
            className="market-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget)
                setView(activeAgent ? "chat" : "new");
            }}
          >
            <div
              className="settings-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Settings"
            >
              <SettingsNav
                tab={settingsTab}
                onTab={setSettingsTab}
                account={settings.account}
              />
              <SettingsView
                tab={settingsTab}
                onTab={setSettingsTab}
                onClose={() => setView(activeAgent ? "chat" : "new")}
                settings={settings}
                keys={keys}
                onSettings={setSettings}
                onKeys={setKeys}
              />
            </div>
          </div>
        )}
        {view === "schedule" ? (
          <SchedulePage
            agents={agents}
            onClose={() => setView(activeAgent ? "chat" : "new")}
            onRoutine={(agentId, id) => {
              choose(agentId);
              setProfileOpen(false);
              setInboxOpen(false);
              setRoutine({ agentId, id });
            }}
          />
        ) : view === "chat" && activeGroupObj ? (
          <ChannelView
            key={activeGroupObj.id}
            group={activeGroupObj}
            agents={agents}
            threads={threadLists[activeGroupObj.id] ?? []}
            threadsLoading={!threadLists[activeGroupObj.id]}
            threadLoading={
              !!activeThread &&
              !histories[`g:${activeGroupObj.id}:${activeThread}`]
            }
            openThread={activeThread}
            threadMessages={
              activeThread
                ? (histories[`g:${activeGroupObj.id}:${activeThread}`] ?? [])
                : []
            }
            live={
              activeThread
                ? live[`g:${activeGroupObj.id}:${activeThread}`]
                : undefined
            }
            liveThreads={
              new Set(
                Object.keys(live)
                  .filter((k) => k.startsWith(`g:${activeGroupObj.id}:`))
                  .map((k) => k.split(":")[2]),
              )
            }
            approvals={
              activeThread
                ? (approvals[`g:${activeGroupObj.id}:${activeThread}`] ?? [])
                : []
            }
            onApprove={(id, allow, all) =>
              void api().chat.approve(id, allow, all)
            }
            onOpenThread={(tid) => openThread(activeGroupObj.id, tid)}
            onSend={async (text, threadId) => {
              const gid = activeGroupObj.id;
              try {
                const sent = await api().groups.send(gid, text, threadId);
                const key = `g:${gid}:${sent.threadId}`;
                setHistories((h) => ({
                  ...h,
                  [key]: [...(h[key] ?? []), sent.userMessage],
                }));
                // the first agent may already have started; keep its name
                setLive((l) =>
                  l[key] ? l : { ...l, [key]: { requestId: "", text: "" } },
                );
                setActiveThread(sent.threadId);
                refreshThreads(gid);
              } catch {
                // already working there; the Stop button is showing
              }
            }}
            onStop={(tid) => void api().groups.stop(tid)}
            onUpdateThread={async (tid, patch) => {
              await api().groups.updateThread(activeGroupObj.id, tid, patch);
              refreshThreads(activeGroupObj.id);
            }}
            onSaveMembers={async (members) => {
              const g = await api().groups.update(activeGroupObj.id, {
                members,
              });
              setGroups((gs) => gs.map((x) => (x.id === g.id ? g : x)));
            }}
            onRename={async (name) => {
              const g = await api().groups.update(activeGroupObj.id, { name });
              setGroups((gs) => gs.map((x) => (x.id === g.id ? g : x)));
            }}
            onDelete={async () => {
              setGroups(await api().groups.remove(activeGroupObj.id));
              setActiveGroup(null);
              setActiveThread(null);
            }}
          />
        ) : view === "new" || !activeAgent ? (
          <NewAgentView
            first={agents.length === 0}
            taken={agents.map((a) => a.name)}
            onCreated={created}
          />
        ) : (
          <div
            className={`chat-layout${profileOpen || inboxOpen || routineHere ? " has-profile" : ""}${routineHere ? " has-routine" : ""}`}
          >
            <ChatView
              key={activeAgent.id}
              profileOpen={profileOpen}
              onOpenProfile={() => {
                setInboxOpen(false);
                setRoutine(null);
                setProfileOpen((open) => !open);
              }}
              agent={activeAgent}
              team={agents}
              messages={histories[activeAgent.id] ?? []}
              live={live[activeAgent.id]}
              settings={settings}
              keys={keys}
              onSend={(text, options) => send(activeAgent.id, text, options)}
              onStop={() => {
                const req = live[activeAgent.id];
                if (req) void api().chat.cancel(req.requestId);
              }}
              onDelete={() => removed(activeAgent.id)}
              onClear={async () => {
                await api().chat.clear(activeAgent.id);
                setHistories((h) => ({ ...h, [activeAgent.id]: [] }));
              }}
              onOpenSettings={() => openSettings("ai")}
              onModel={(model) => void updateAgent(activeAgent.id, { model })}
              onThinking={(thinking) =>
                void updateAgent(activeAgent.id, { thinking })
              }
              approvals={approvals[activeAgent.id] ?? []}
              onMark={async (messageId, patch) => {
                const list = await api().chat.mark(
                  activeAgent.id,
                  messageId,
                  patch,
                );
                setHistories((h) => ({ ...h, [activeAgent.id]: list }));
              }}
              onApprove={(id, allow, all) =>
                void api().chat.approve(id, allow, all)
              }
            />
            {routineHere && routine && (
              <RoutinePanel
                agent={activeAgent}
                routineId={routine.id}
                onClose={() => setRoutine(null)}
              />
            )}
            {inboxOpen && !profileOpen && !routineHere && (
              <InboxPanel
                items={inbox}
                onOpen={(agent) => choose(agent)}
                onClose={() => setInboxOpen(false)}
              />
            )}
            {profileOpen && !routineHere && (
              <AgentProfile
                agent={activeAgent}
                settings={settings}
                keys={keys}
                messages={histories[activeAgent.id] ?? []}
                onUpdate={async (patch) => {
                  const next = await api().agents.update(activeAgent.id, patch);
                  setAgents((list) =>
                    (list ?? []).map((a) => (a.id === next.id ? next : a)),
                  );
                }}
                onClose={() => setProfileOpen(false)}
                onClear={async () => {
                  await api().chat.clear(activeAgent.id);
                  setHistories((h) => ({ ...h, [activeAgent.id]: [] }));
                }}
                onDelete={() => removed(activeAgent.id)}
                onBrowseSkills={() => {
                  setMarketTab("skills");
                  setView("apps");
                }}
                onRoutine={(id) => setRoutine({ agentId: activeAgent.id, id })}
                onAgent={(next) =>
                  setAgents((list) =>
                    (list ?? []).map((a) => (a.id === next.id ? next : a)),
                  )
                }
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
