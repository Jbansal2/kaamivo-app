import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { systemPrompt, type Agent, type AgentId } from "@shared/agents";
import { extractHandoff } from "@shared/handoff";
import { extractMemories } from "@shared/memory";
import { noKeyNeeded, providerById, type ModelChoice } from "@shared/models";
import type {
  ChatMessage,
  Group,
  StreamEvent,
  Thread,
  ThreadSummary,
} from "@shared/types";
import type { AgentStore } from "./agents";
import type { Memory } from "./memory";
import type { ReplyRequest, Turn } from "./providers";
import type { Secrets } from "./secrets";
import type { Store } from "./store";
import { estimateTokens, type Usage } from "./usage";
import { workFolder } from "./workspace";
import { languageRule } from "@shared/language";

/** How many agents may take a turn, one after another, for one message. */
export const MAX_HANDOFFS = 6;
/** Turns one message may take: two per member plus a few, never endless. */
export const turnLimit = (members: number) =>
  Math.min(30, Math.max(MAX_HANDOFFS, members * 2 + 2));
const NAME_MAX = 60;
const CONTEXT = 40;

/** The teammate the message @mentions or names first, if any. */
export function namedSpeaker(
  text: string,
  members: Agent[],
): Agent | undefined {
  const lower = text.toLowerCase();
  const mentioned = members.find((a) =>
    lower.includes(`@${a.name.toLowerCase()}`),
  );
  if (mentioned) return mentioned;
  // "Kabir shuru kare…": the teammate named first in the message starts
  let first: Agent | undefined;
  let at = Infinity;
  for (const a of members) {
    const m = new RegExp(
      `(^|[^\\p{L}])${a.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}])`,
      "u",
    ).exec(lower);
    if (m && m.index < at) {
      at = m.index;
      first = a;
    }
  }
  return first;
}

/** Who should start: an @mention, else the member whose job fits best. */
export function firstSpeaker(
  text: string,
  members: Agent[],
): Agent | undefined {
  const named = namedSpeaker(text, members);
  if (named) return named;
  const lower = text.toLowerCase();
  const words = new Set(lower.match(/\p{L}{3,}/gu) ?? []);
  let best = members[0];
  let score = 0;
  for (const a of members) {
    const job =
      `${a.title} ${a.purpose}`.toLowerCase().match(/\p{L}{3,}/gu) ?? [];
    const s = job.filter((w) => words.has(w)).length;
    if (s > score) {
      score = s;
      best = a;
    }
  }
  return best;
}

/** "Kabir, Meera, Rohan +2": a group chat's name when none is given */
export const autoName = (names: string[]) =>
  names.length <= 3
    ? names.join(", ")
    : `${names.slice(0, 3).join(", ")} +${names.length - 3}`;

/** a thread's title: the start of its first message */
export const threadTitle = (text: string) => {
  const line = text
    .trim()
    .split("\n")[0]
    .replace(/[*_`#>]/g, "")
    .trim();
  return line.length > 60 ? `${line.slice(0, 57)}…` : line || "New thread";
};

export const EVERYONE = "everyone";

const GROUP_RULES = (group: Group, members: Agent[]) => `

You are in the team chat "${group.name}" with: ${members.map((m) => m.name).join(", ")}. The user and every teammate see the whole conversation; teammates' messages start with their name in [brackets]. Do only the part that fits your job, building on what teammates already did. When the next part belongs to a teammate, finish your part and end with the HANDOFF line: in this team chat the handoff happens right away, no approval needed. When the work is done, don't hand off; just give the final answer.

Keep the team moving: if one of your steps is denied, times out or fails, say so in one short line (e.g. "Couldn't make the file: permission was denied") and still hand over to the next teammate so they can do their part. Don't stop to ask the user a question unless nobody can continue without the answer.`;

type Deps = {
  dir: string;
  agents: AgentStore;
  secrets: Secrets;
  store: Store;
  stream: (req: ReplyRequest) => Promise<string>;
  emit: (event: StreamEvent) => void;
  memory?: Memory;
  usage?: Usage;
  now?: () => Date;
};

/**
 * Team chats ("channels", like OpenBot's): a few agents in one chat. A
 * message goes to the member whose job fits (or the one you @mention); each
 * one does its part and hands over to the next on its own.
 */
export function createGroups({
  dir,
  agents,
  secrets,
  store,
  stream,
  emit,
  memory,
  usage,
  now = () => new Date(),
}: Deps) {
  const file = join(dir, "groups.json");
  let data: { groups: Group[]; threads: Record<string, Thread[]> } = {
    groups: [],
    threads: {},
  };
  try {
    const raw = JSON.parse(readFileSync(file, "utf8"));
    data = {
      groups: Array.isArray(raw?.groups) ? raw.groups : [],
      threads:
        raw?.threads && typeof raw.threads === "object" ? raw.threads : {},
    };
    // older files kept one long chat per group: it becomes its first thread
    if (raw?.chats && typeof raw.chats === "object")
      for (const [gid, list] of Object.entries(raw.chats)) {
        const msgs = Array.isArray(list) ? (list as ChatMessage[]) : [];
        if (!msgs.length || data.threads[gid]?.length) continue;
        const first = msgs.find((m) => m.role === "user");
        data.threads[gid] = [
          {
            id: randomUUID(),
            title: threadTitle(first?.text ?? "Earlier chat"),
            createdAt: msgs[0].at,
            updatedAt: msgs[msgs.length - 1].at,
            messages: msgs,
          },
        ];
      }
  } catch {
    // no groups yet
  }
  // "Everyone": every agent, always there (like OpenMausBot)
  if (!data.groups.some((g) => g.id === EVERYONE))
    data.groups = [
      {
        id: EVERYONE,
        name: "Everyone",
        members: agents.list().map((a) => a.id),
        createdAt: now().toISOString(),
        everyone: true,
      },
      ...data.groups,
    ];
  const persist = () => {
    writeFileSync(`${file}.tmp`, JSON.stringify(data), "utf8");
    renameSync(`${file}.tmp`, file);
  };
  /** threadId -> the running reply, so Stop ends the whole chain */
  const running = new Map<string, AbortController>();
  // a thread that ran out of turns -> the teammate who was handed the work
  const paused = new Map<string, AgentId>();

  const get = (id: string) => data.groups.find((g) => g.id === id);
  const threadsOf = (gid: string) => data.threads[gid] ?? [];
  const findThread = (gid: string, tid: string) =>
    threadsOf(gid).find((t) => t.id === tid);
  const history = (gid: string, tid: string) =>
    findThread(gid, tid)?.messages ?? [];
  const append = (gid: string, tid: string, m: ChatMessage) => {
    const t = findThread(gid, tid);
    if (!t) return;
    t.messages = [...t.messages, m].slice(-400);
    t.updatedAt = m.at;
    persist();
  };
  const summary = (t: Thread): ThreadSummary => {
    const replies = t.messages.filter((m) => m.role === "assistant");
    return {
      id: t.id,
      title: t.title,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      ...(t.pinned ? { pinned: true } : {}),
      ...(t.archived ? { archived: true } : {}),
      firstText: t.messages.find((m) => m.role === "user")?.text ?? "",
      replies: replies.length,
      lastReplyAt: replies.at(-1)?.at ?? null,
      repliers: [
        ...new Set(
          replies.map((m) => m.speaker).filter((x): x is string => !!x),
        ),
      ],
    };
  };
  const membersOf = (g: Group) =>
    g.members.map((id) => agents.get(id)).filter((a): a is Agent => !!a);

  const clean = (
    raw: { name?: unknown; members?: unknown },
    everyone = false,
  ) => {
    const members = Array.isArray(raw.members)
      ? [
          ...new Set(
            raw.members.filter(
              (m): m is string => typeof m === "string" && !!agents.get(m),
            ),
          ),
        ]
      : [];
    if (members.length < (everyone ? 1 : 2))
      throw new Error(
        everyone ? "Keep at least one agent." : "Add at least two agents.",
      );
    const typed = typeof raw.name === "string" ? raw.name.trim() : "";
    const name =
      typed || autoName(members.map((m) => agents.get(m)?.name ?? "Agent"));
    return { name: name.slice(0, NAME_MAX), members };
  };

  /** the group chat from one member's point of view */
  const turnsFor = (g: Group, tid: string, me: AgentId): Turn[] =>
    history(g.id, tid)
      .filter((m) => !m.error)
      .slice(-CONTEXT)
      .map((m) => {
        if (m.role === "user") return { role: "user" as const, text: m.text };
        if (m.speaker === me)
          return { role: "assistant" as const, text: m.text };
        const who = agents.get(m.speaker ?? "")?.name ?? "A teammate";
        return { role: "user" as const, text: `[${who}]: ${m.text}` };
      });

  async function turn(
    g: Group,
    tid: string,
    speaker: Agent,
    signal: AbortSignal,
  ) {
    const requestId = randomUUID();
    const choice: ModelChoice =
      speaker.model ?? store.getSettings().defaultModel;
    const team = membersOf(g);
    emit({
      requestId,
      type: "started",
      agent: `g:${g.id}:${tid}`,
      speaker: speaker.id,
    });
    const started = now().getTime();
    const steps = new Map<string, string>();
    let tokens: { input: number; output: number } | null = null;
    let partial = "";
    const finish = (m: ChatMessage, type: "done" | "error") => {
      m.durationMs = Math.max(0, now().getTime() - started);
      append(g.id, tid, m);
      emit({ requestId, type, message: m } as StreamEvent);
    };
    try {
      const viaAccount = choice.provider === "claudecode";
      const workspace = viaAccount ? workFolder(speaker) : undefined;
      const apiKey =
        secrets.get(choice.provider) ??
        (noKeyNeeded(choice.provider) ? "local" : "");
      if (!apiKey)
        throw new Error(
          `Add your ${providerById(choice.provider)?.name ?? choice.provider} API key in Settings so ${speaker.name} can reply.`,
        );
      const system =
        systemPrompt(
          speaker,
          team,
          now().toDateString(),
          viaAccount && speaker.computer
            ? (speaker.computerStyle ?? "person")
            : false,
          memory?.list(speaker.id).map((m) => m.text) ?? [],
          viaAccount,
          workspace,
          true,
        ) +
        GROUP_RULES(g, team) +
        languageRule(
          history(g.id, tid)
            .filter((m) => m.role === "user")
            .at(-1)?.text,
        );
      const turns = turnsFor(g, tid, speaker.id);
      const full = await stream({
        provider: choice.provider,
        model: choice.model,
        apiKey,
        system,
        requestId,
        computer: viaAccount && !!speaker.computer,
        turns,
        signal,
        onTokens: (t) => (tokens = t),
        ...(workspace ? { workspace, agentId: speaker.id } : {}),
        ...(speaker.thinking && speaker.thinking !== "auto"
          ? { effort: speaker.thinking }
          : {}),
        onText: (text) => {
          partial += text;
          emit({ requestId, type: "delta", text });
        },
        onStep: (step) => {
          if (step.status === "running") steps.set(step.id, step.label);
          emit({
            requestId,
            type: "step",
            step: { ...step, label: step.label || steps.get(step.id) || "" },
          });
        },
      });
      const counted = tokens as { input: number; output: number } | null;
      const input =
        counted?.input ??
        estimateTokens(system + turns.map((t) => t.text).join("\n"));
      const output = counted?.output ?? estimateTokens(full);
      usage?.record(speaker.id, {
        replies: 1,
        inputTokens: input,
        outputTokens: output,
        estimatedTokens: counted ? 0 : input + output,
      });
      const mem = extractMemories(full);
      const added = memory?.add(speaker.id, mem.memories).added ?? [];
      const { text, handoff } = extractHandoff(mem.text, speaker.id, team);
      finish(
        {
          id: randomUUID(),
          role: "assistant",
          speaker: speaker.id,
          text: text || "(No reply.)",
          at: now().toISOString(),
          model: choice,
          ...(steps.size ? { steps: [...steps.values()] } : {}),
          ...(added.length ? { remembered: added.map((m) => m.text) } : {}),
          ...(handoff
            ? { handoff: { ...handoff, status: "approved" as const } }
            : {}),
        },
        "done",
      );
      return handoff ? agents.get(handoff.to) : undefined;
    } catch (error) {
      const stopped = (error as Error).name === "AbortError";
      finish(
        {
          id: randomUUID(),
          role: "assistant",
          speaker: speaker.id,
          text: stopped
            ? // hide the HANDOFF / REMEMBER lines it was still writing
              `${partial ? `${extractHandoff(extractMemories(partial).text, speaker.id, team).text}\n\n` : ""}(Stopped.)`
            : (error as Error).message,
          at: now().toISOString(),
          model: choice,
          ...(stopped ? {} : { error: true }),
        },
        stopped ? "done" : "error",
      );
      return undefined;
    }
  }

  return {
    list: () => data.groups,
    /** a channel's threads, newest activity last */
    threads: (gid: string) =>
      threadsOf(gid)
        .map(summary)
        .sort((x, y) => x.createdAt.localeCompare(y.createdAt)),
    history,
    create(raw: { name?: unknown; members?: unknown }): Group {
      const g: Group = {
        id: randomUUID(),
        ...clean(raw),
        createdAt: now().toISOString(),
      };
      data.groups = [...data.groups, g];
      data.threads[g.id] = [];
      persist();
      return g;
    },
    update(id: string, raw: { name?: unknown; members?: unknown }) {
      const g = get(id);
      if (!g) throw new Error("That channel no longer exists.");
      // a name made from the members follows the members; a typed one stays
      const madeUp =
        g.name ===
        autoName(g.members.map((m) => agents.get(m)?.name ?? "Agent"));
      const next = clean(
        {
          name: g.everyone
            ? "Everyone"
            : (raw.name ?? (madeUp && raw.members ? "" : g.name)),
          members: raw.members ?? g.members,
        },
        !!g.everyone,
      );
      data.groups = data.groups.map((x) =>
        x.id === id ? { ...x, ...next } : x,
      );
      persist();
      return get(id)!;
    },
    remove(id: string) {
      const g = get(id);
      if (!g || g.everyone) return data.groups;
      for (const t of threadsOf(id)) running.get(t.id)?.abort();
      data.groups = data.groups.filter((x) => x.id !== id);
      delete data.threads[id];
      persist();
      return data.groups;
    },
    /** rename, pin or archive a thread */
    updateThread(
      gid: string,
      tid: string,
      patch: { title?: unknown; pinned?: unknown; archived?: unknown },
    ) {
      const t = findThread(gid, tid);
      if (!t) throw new Error("That thread no longer exists.");
      if (typeof patch.title === "string" && patch.title.trim())
        t.title = patch.title.trim().slice(0, 80);
      if (typeof patch.pinned === "boolean") {
        if (patch.pinned) t.pinned = true;
        else delete t.pinned;
      }
      if (typeof patch.archived === "boolean") {
        if (patch.archived) t.archived = true;
        else delete t.archived;
      }
      persist();
      return summary(t);
    },
    /** a new agent joins Everyone */
    addToEveryone(agent: AgentId) {
      data.groups = data.groups.map((g) =>
        g.everyone && !g.members.includes(agent)
          ? { ...g, members: [...g.members, agent] }
          : g,
      );
      persist();
    },
    /** an agent was deleted: take it out of every channel */
    forgetAgent(agent: AgentId) {
      data.groups = data.groups.map((g) => ({
        ...g,
        members: g.members.filter((m) => m !== agent),
      }));
      persist();
    },
    isBusy: (tid: string) => running.has(tid),
    stop(tid: string) {
      running.get(tid)?.abort();
    },
    /**
     * Post in a channel: without a thread id it starts a new thread. The
     * member whose job fits replies, then hands over by themselves.
     */
    send(id: string, text: string, threadId?: string) {
      const g = get(id);
      if (!g) throw new Error("That channel no longer exists.");
      let t = threadId ? findThread(id, threadId) : undefined;
      if (threadId && !t) throw new Error("That thread no longer exists.");
      if (t && running.has(t.id))
        throw new Error("The team is still working here. Stop it first.");
      const userMessage: ChatMessage = {
        id: randomUUID(),
        role: "user",
        text: text.trim(),
        at: now().toISOString(),
      };
      if (!t) {
        t = {
          id: randomUUID(),
          title: threadTitle(text),
          createdAt: userMessage.at,
          updatedAt: userMessage.at,
          messages: [],
        };
        data.threads[id] = [...threadsOf(id), t];
      }
      if (t.archived) delete t.archived;
      const tid = t.id;
      append(id, tid, userMessage);
      const controller = new AbortController();
      running.set(tid, controller);
      const done = (async () => {
        try {
          const members = membersOf(g);
          // after a pause, "continue" goes to whoever was handed the work
          const resume = paused.get(tid);
          paused.delete(tid);
          let speaker =
            (resume && !namedSpeaker(text, members)
              ? members.find((m) => m.id === resume)
              : undefined) ?? firstSpeaker(text, members);
          const limit = turnLimit(g.members.length);
          let hop = 0;
          for (; speaker && hop < limit; hop++) {
            if (controller.signal.aborted) break;
            const next = await turn(g, tid, speaker, controller.signal);
            speaker = next && next.id !== speaker.id ? next : undefined;
          }
          // out of turns with work still handed over: say so, don't just stop
          if (speaker && !controller.signal.aborted) {
            paused.set(tid, speaker.id);
            append(id, tid, {
              id: randomUUID(),
              role: "assistant",
              speaker: speaker.id,
              at: now().toISOString(),
              text: `Paused after ${hop} turns so the team doesn't run forever. Say "continue" and I'll pick up from here.`,
            });
          }
        } finally {
          running.delete(tid);
          emit({ type: "group-idle", group: id, thread: tid });
        }
      })();
      return { threadId: tid, userMessage, done };
    },
  };
}

export type Groups = ReturnType<typeof createGroups>;
