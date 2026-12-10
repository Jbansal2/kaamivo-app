import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentId } from "@shared/agents";
import { MEMORY_LIMIT, MEMORY_MAX } from "@shared/memory";
import type { MemoryItem } from "@shared/types";

const same = (a: string, b: string) =>
  a.trim().toLowerCase().replace(/\s+/g, " ") ===
  b.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Long-term memory, kept separately for each agent: what one agent
 * remembers is never shown to another.
 */
export function createMemory(dir: string, now = () => new Date()) {
  const file = join(dir, "memory.json");
  const all: Record<AgentId, MemoryItem[]> = Object.create(null);
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as unknown;
    if (raw && typeof raw === "object" && !Array.isArray(raw))
      for (const [agent, items] of Object.entries(raw))
        if (Array.isArray(items))
          all[agent] = items.filter(
            (m): m is MemoryItem =>
              !!m && typeof m.id === "string" && typeof m.text === "string",
          );
  } catch {
    // no memories yet
  }
  const save = () => writeFileSync(file, JSON.stringify(all, null, 2));

  const list = (agent: AgentId): MemoryItem[] => all[agent] ?? [];

  return {
    list,
    /** Adds facts, skipping ones the agent already remembers. */
    add(agent: AgentId, facts: string[]) {
      const items = [...list(agent)];
      const added: MemoryItem[] = [];
      for (const raw of facts) {
        const text = raw.replace(/\s+/g, " ").trim().slice(0, MEMORY_MAX);
        if (!text || items.some((m) => same(m.text, text))) continue;
        const item = { id: randomUUID(), text, at: now().toISOString() };
        items.push(item);
        added.push(item);
      }
      if (added.length) {
        all[agent] = items.slice(-MEMORY_LIMIT);
        save();
      }
      return { items: list(agent), added };
    },
    remove(agent: AgentId, id: string) {
      all[agent] = list(agent).filter((m) => m.id !== id);
      save();
      return list(agent);
    },
    clear(agent: AgentId) {
      delete all[agent];
      save();
      return [] as MemoryItem[];
    },
  };
}

export type Memory = ReturnType<typeof createMemory>;
