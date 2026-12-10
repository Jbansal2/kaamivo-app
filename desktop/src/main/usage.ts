import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentId } from "@shared/agents";
import type { ChatMessage, UsageCounts, UsageSummary } from "@shared/types";

/** local calendar day, e.g. "2026-12-01" */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const empty = (): UsageCounts => ({
  messages: 0,
  replies: 0,
  inputTokens: 0,
  outputTokens: 0,
  estimatedTokens: 0,
});

/** about 4 characters per token, for providers that don't say */
export const estimateTokens = (text: string) => Math.ceil(text.length / 4);

type Days = Record<string, Record<AgentId, UsageCounts>>;

function addInto(into: UsageCounts, c: Partial<UsageCounts>) {
  into.messages += c.messages ?? 0;
  into.replies += c.replies ?? 0;
  into.inputTokens += c.inputTokens ?? 0;
  into.outputTokens += c.outputTokens ?? 0;
  into.estimatedTokens += c.estimatedTokens ?? 0;
}

/**
 * What the person used, kept per day and per agent: messages, replies and
 * tokens. Real token counts come from the AI service; when it doesn't
 * report them, they are estimated from the text (and marked as such).
 */
const DELETED = "~deleted";

export function createUsage(
  dir: string,
  /** earlier chats, to fill in history the first time */
  history: () => Record<AgentId, ChatMessage[]>,
  now = () => new Date(),
) {
  const file = join(dir, "usage.json");
  let days: Days = Object.create(null);
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as { days?: Days };
    if (raw?.days && typeof raw.days === "object") days = raw.days;
  } catch {
    // first run: rebuild from saved chats so the streak isn't zero
    for (const [agent, messages] of Object.entries(history())) {
      for (const m of messages) {
        if (!m?.at) continue;
        const day = dayKey(new Date(m.at));
        const tokens = estimateTokens(m.text ?? "");
        const slot = ((days[day] ??= Object.create(null))[agent] ??= empty());
        if (m.role === "user")
          addInto(slot, {
            messages: 1,
            inputTokens: tokens,
            estimatedTokens: tokens,
          });
        else
          addInto(slot, {
            replies: 1,
            outputTokens: tokens,
            estimatedTokens: tokens,
          });
      }
    }
    save();
  }

  function save() {
    writeFileSync(file, JSON.stringify({ days }, null, 2));
  }

  return {
    record(agent: AgentId, counts: Partial<UsageCounts>) {
      const day = dayKey(now());
      addInto(((days[day] ??= Object.create(null))[agent] ??= empty()), counts);
      save();
    },
    /** a deleted agent's rows move to "Deleted agent", so the totals stay
     *  right and a new agent with the same id starts at zero */
    forget(agent: AgentId) {
      let changed = false;
      for (const byAgent of Object.values(days)) {
        const rows = byAgent[agent];
        if (!rows || agent === DELETED) continue;
        addInto((byAgent[DELETED] ??= empty()), rows);
        delete byAgent[agent];
        changed = true;
      }
      if (changed) save();
    },
    summary(
      agents: { id: AgentId; name: string }[],
      sinceDays?: number,
    ): UsageSummary {
      const today = now();
      const cutoff = sinceDays
        ? dayKey(
            new Date(
              today.getFullYear(),
              today.getMonth(),
              today.getDate() - (sinceDays - 1),
            ),
          )
        : "";
      const total = empty();
      const perAgent = new Map<AgentId, UsageCounts & { lastDay: string }>();
      const activity: Record<string, number> = {};
      for (const [day, byAgent] of Object.entries(days)) {
        let count = 0;
        for (const [agent, c] of Object.entries(byAgent)) {
          count += c.messages + c.replies;
          if (cutoff && day < cutoff) continue;
          addInto(total, c);
          const row = perAgent.get(agent) ?? { ...empty(), lastDay: "" };
          addInto(row, c);
          if (day > row.lastDay) row.lastDay = day;
          perAgent.set(agent, row);
        }
        if (count) activity[day] = count;
      }
      // streak: days in a row with activity, ending today (or yesterday,
      // so it doesn't reset before you've had a chance today)
      const active = (d: Date) => !!activity[dayKey(d)];
      const cursor = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate(),
      );
      if (!active(cursor)) cursor.setDate(cursor.getDate() - 1);
      let current = 0;
      while (active(cursor)) {
        current++;
        cursor.setDate(cursor.getDate() - 1);
      }
      let longest = 0;
      let run = 0;
      let prev = "";
      for (const day of Object.keys(activity).sort()) {
        const p = new Date(`${day}T12:00:00`);
        p.setDate(p.getDate() - 1);
        run = prev === dayKey(p) ? run + 1 : 1;
        longest = Math.max(longest, run);
        prev = day;
      }
      const names = new Map(agents.map((a) => [a.id, a.name]));
      return {
        streak: { current, longest, activeToday: active(today) },
        activeDays: Object.keys(activity).length,
        firstDay: Object.keys(activity).sort()[0] ?? null,
        total,
        agents: [...perAgent.entries()]
          .map(([id, c]) => ({
            id,
            name: names.get(id) ?? "Deleted agent",
            ...c,
          }))
          .sort(
            (a, b) =>
              b.inputTokens +
                b.outputTokens -
                (a.inputTokens + a.outputTokens) || b.messages - a.messages,
          ),
        activity,
      };
    },
  };
}

export type Usage = ReturnType<typeof createUsage>;
