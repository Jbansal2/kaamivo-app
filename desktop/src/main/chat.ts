import { randomUUID } from "node:crypto";
import { systemPrompt, type Agent, type AgentId } from "@shared/agents";
import { extractHandoff } from "@shared/handoff";
import {
  noKeyNeeded,
  providerById,
  type ModelChoice,
  type ProviderId,
} from "@shared/models";
import type { ChatMessage, SendOptions, StreamEvent } from "@shared/types";
import type { AgentStore } from "./agents";
import type { ReplyRequest, Turn } from "./providers";
import type { Secrets } from "./secrets";
import type { Store } from "./store";
import type { Memory } from "./memory";
import { estimateTokens, type Usage } from "./usage";
import { taskWorkspace, workFolder } from "./workspace";
import { attachmentNote, copyAttachments } from "./files";
import { isTeach, TEACH_RULE, UNTIL_DONE_RULE } from "@shared/modes";
import { languageRule } from "@shared/language";
import { extractMemories } from "@shared/memory";

/** How many earlier messages an agent sees when it replies. */
export const CONTEXT_MESSAGES = 40;

type Deps = {
  store: Store;
  agents: AgentStore;
  secrets: Secrets;
  stream: (req: ReplyRequest) => Promise<string>;
  emit: (event: StreamEvent) => void;
  baseUrlFor?: (provider: ProviderId) => string | undefined;
  now?: () => Date;
  memory?: Memory;
  usage?: Usage;
};

const providerName = (id: ProviderId) => providerById(id)?.name ?? id;

/** What a new agent says first, so its chat doesn't start empty. */
export function welcomeText(agent: { name: string; title?: string }) {
  const title = agent.title?.trim();
  // "Product Manager" -> "product manager"; acronyms like CEO stay
  const role = title
    ? `, your ${title
        .split(/(\s+)/)
        .map((w) => (/^[A-Z][a-z]+$/.test(w) ? w.toLowerCase() : w))
        .join("")}`
    : "";
  return `Hi, I'm ${agent.name}${role}. What would you like me to do?`;
}

export function createChat({
  store,
  agents,
  secrets,
  stream,
  emit,
  baseUrlFor,
  now = () => new Date(),
  memory,
  usage,
}: Deps) {
  const running = new Map<string, AbortController>();
  const busyAgents = new Map<string, AgentId>();

  const toTurns = (messages: ChatMessage[], canOpenFiles = false): Turn[] =>
    messages
      .filter((m) => !m.error)
      .slice(-CONTEXT_MESSAGES)
      .map((m) => {
        const handoffNote =
          m.role === "assistant" && m.handoff
            ? `\nHANDOFF -> ${m.handoff.to}: ${m.handoff.note}`
            : "";
        const files =
          m.role === "user" && m.attachments?.length
            ? attachmentNote(m.attachments, canOpenFiles)
            : "";
        return { role: m.role, text: m.text + handoffNote + files };
      });

  function append(agent: AgentId, message: ChatMessage) {
    store.saveHistory(agent, [...store.history(agent), message]);
  }

  /** The instructions an agent gets for a reply with this AI. */
  function systemFor(me: Agent, choice: ModelChoice) {
    // only Claude Code gets tools, a work folder and the computer
    const viaAccount = choice.provider === "claudecode";
    return systemPrompt(
      me,
      agents.list(),
      now().toDateString(),
      viaAccount && me.computer ? (me.computerStyle ?? "person") : false,
      memory?.list(me.id).map((m) => m.text) ?? [],
      viaAccount,
      viaAccount ? workFolder(me) : undefined,
    );
  }

  async function reply(
    agent: AgentId,
    requestId: string,
    choice: ModelChoice,
    /** this is the backup AI answering, so don't fall back again */
    isBackup = false,
  ): Promise<void> {
    const controller = new AbortController();
    running.set(requestId, controller);
    busyAgents.set(requestId, agent);
    let partial = "";
    const startedAt = now().getTime();
    // tool steps of this reply, in order (id -> label)
    const steps = new Map<string, string>();
    const finish = (message: ChatMessage, type: "done" | "error") => {
      message.durationMs = Math.max(0, now().getTime() - startedAt);
      append(agent, message);
      emit({ requestId, type, message } as StreamEvent);
    };
    const me = agents.get(agent) ?? {
      id: agent,
      name: "this agent",
      title: "",
      color: "",
      shape: "square" as const,
      purpose: "",
      createdAt: "",
    };
    try {
      // account providers (Claude Code) sign in on their own; no key needed
      const viaAccount = choice.provider === "claudecode";
      const apiKey =
        secrets.get(choice.provider) ??
        (noKeyNeeded(choice.provider) ? "local" : "");
      if (!apiKey)
        throw new Error(
          `Add your ${providerName(choice.provider)} API key in Settings to talk to ${me.name}.`,
        );
      let tokens: { input: number; output: number } | null = null;
      // Claude Code agents work in their own task folder, or one the user chose
      const workspace = viaAccount ? workFolder(me) : undefined;
      const system = systemFor(me, choice);
      const history = store.history(agent);
      const turns = toTurns(history, viaAccount);
      const lastAsk = history.filter((m) => m.role === "user").at(-1);
      const untilDone = !!lastAsk?.untilDone;
      const modes =
        (untilDone ? UNTIL_DONE_RULE : "") +
        (lastAsk && isTeach(lastAsk.text) ? TEACH_RULE : "");
      const full = await stream({
        onTokens: (t) => (tokens = t),
        ...(workspace ? { workspace, agentId: agent } : {}),
        ...(me.thinking && me.thinking !== "auto"
          ? { effort: me.thinking }
          : untilDone
            ? { effort: "high" }
            : {}),
        provider: choice.provider,
        model: choice.model,
        apiKey,
        system:
          system +
          modes +
          languageRule(turns.filter((t) => t.role === "user").at(-1)?.text),
        requestId,
        computer: viaAccount && !!me.computer,
        turns,
        signal: controller.signal,
        baseUrl: baseUrlFor?.(choice.provider),
        onText: (text) => {
          partial += text;
          emit({ requestId, type: "delta", text });
        },
        onStep: (step) => {
          if (step.status === "running") steps.set(step.id, step.label);
          emit({
            requestId,
            type: "step",
            step: {
              ...step,
              label: step.label || steps.get(step.id) || "",
            },
          });
        },
      });
      // what this reply cost, real when the service said, else estimated
      const counted = tokens as { input: number; output: number } | null;
      if (counted)
        usage?.record(agent, {
          replies: 1,
          inputTokens: counted.input,
          outputTokens: counted.output,
        });
      else {
        const input = estimateTokens(
          system + turns.map((t) => t.text).join("\n"),
        );
        const output = estimateTokens(full);
        usage?.record(agent, {
          replies: 1,
          inputTokens: input,
          outputTokens: output,
          estimatedTokens: input + output,
        });
      }
      const mem = extractMemories(full);
      const added = memory?.add(agent, mem.memories).added ?? [];
      // one-to-one chats have no handoffs: drop a stray HANDOFF line
      const { text } = extractHandoff(mem.text, agent, agents.list());
      finish(
        {
          id: randomUUID(),
          role: "assistant",
          text: text || "(No reply.)",
          at: now().toISOString(),
          model: choice,
          ...(steps.size ? { steps: [...steps.values()] } : {}),
          ...(added.length ? { remembered: added.map((m) => m.text) } : {}),
        },
        "done",
      );
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        finish(
          {
            id: randomUUID(),
            role: "assistant",
            text: partial
              ? `${extractHandoff(partial, agent, agents.list()).text}\n\n(Stopped.)`
              : "(Stopped.)",
            at: now().toISOString(),
            model: choice,
          },
          "done",
        );
      } else if (
        !isBackup &&
        !partial &&
        me.backup &&
        (me.backup.provider !== choice.provider ||
          me.backup.model !== choice.model)
      ) {
        // its AI couldn't answer (a usage limit, a missing key, an error):
        // the backup AI takes over this message
        running.delete(requestId);
        busyAgents.delete(requestId);
        return reply(agent, requestId, me.backup, true);
      } else {
        finish(
          {
            id: randomUUID(),
            role: "assistant",
            text: (error as Error).message,
            at: now().toISOString(),
            model: choice,
            error: true,
          },
          "error",
        );
      }
    } finally {
      running.delete(requestId);
      busyAgents.delete(requestId);
    }
  }

  function send(
    agent: AgentId,
    text: string,
    from?: AgentId,
    options: SendOptions = {},
  ) {
    const attachments = options.attachments?.length
      ? copyAttachments(options.attachments, taskWorkspace(agent))
      : [];
    const userMessage: ChatMessage = {
      id: randomUUID(),
      role: "user",
      text: text.trim(),
      at: now().toISOString(),
      ...(from ? { from } : {}),
      ...(attachments.length ? { attachments } : {}),
      ...(options.untilDone ? { untilDone: true } : {}),
    };
    append(agent, userMessage);
    usage?.record(agent, { messages: 1 });
    const requestId = randomUUID();
    const done = reply(
      agent,
      requestId,
      agents.get(agent)?.model ?? store.getSettings().defaultModel,
    );
    return { requestId, userMessage, done };
  }

  /** Say hello in a brand-new agent's empty chat. */
  function greet(agent: AgentId) {
    const me = agents.get(agent);
    if (me && store.history(agent).length === 0)
      append(agent, {
        id: randomUUID(),
        role: "assistant",
        text: welcomeText(me),
        at: now().toISOString(),
      });
    return store.history(agent);
  }

  return {
    send,
    greet,
    /** what the agent is told before each message (Overview → Prompt preview) */
    prompt(agent: AgentId) {
      const me = agents.get(agent);
      if (!me) return "";
      return systemFor(me, me.model ?? store.getSettings().defaultModel);
    },
    cancel(requestId: string) {
      running.get(requestId)?.abort();
    },
    isRunning: (requestId: string) => running.has(requestId),
    /** is this agent in the middle of a reply? */
    isBusy: (agent: AgentId) => [...busyAgents.values()].includes(agent),
  };
}
