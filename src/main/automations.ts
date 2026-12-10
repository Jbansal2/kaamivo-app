import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type {
  Automation,
  AutomationSchedule,
  NewAutomation,
} from "@shared/types";

import { nextRun } from "@shared/schedule";

export { nextRun };

/** how many past runs each automation remembers */
const RUNS_KEPT = 200;
const NAME_MAX = 80;
const PROMPT_MAX = 4000;

/** "Every 15 minutes", "Every day at 9:00 AM", "Weekdays at 6:30 PM" */
export function describeSchedule(s: AutomationSchedule): string {
  if (s.kind === "interval")
    return s.minutes % 60 === 0
      ? `Every ${s.minutes / 60 === 1 ? "hour" : `${s.minutes / 60} hours`}`
      : `Every ${s.minutes} minutes`;
  const [h, m] = s.time.split(":").map(Number);
  const time = new Date(2000, 0, 1, h, m).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  return s.kind === "weekdays" ? `Weekdays at ${time}` : `Every day at ${time}`;
}

function cleanSchedule(raw: unknown): AutomationSchedule {
  const s = (raw ?? {}) as Partial<AutomationSchedule> & {
    minutes?: unknown;
    time?: unknown;
  };
  if (s.kind === "interval") {
    const minutes = Math.round(Number(s.minutes));
    if (!Number.isFinite(minutes) || minutes < 5 || minutes > 10_080)
      throw new Error("Pick between 5 minutes and 7 days.");
    return { kind: "interval", minutes };
  }
  if (s.kind === "daily" || s.kind === "weekdays") {
    if (typeof s.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time))
      throw new Error("Pick a time, e.g. 09:00.");
    return { kind: s.kind, time: s.time };
  }
  throw new Error("Pick when it should run.");
}

/**
 * Automations: tasks an agent does on a schedule (Account menu →
 * Automations). Saved in automations.json; the runner in index.ts sends each
 * one to its agent when it is due, while Kaamivo is open.
 */
export function createAutomations(dir: string, now = () => new Date()) {
  const file = join(dir, "automations.json");
  let data: { items: Automation[]; keepAwake: boolean } = {
    items: [],
    keepAwake: false,
  };
  try {
    const raw = JSON.parse(readFileSync(file, "utf8"));
    data = {
      items: Array.isArray(raw?.items) ? raw.items : [],
      keepAwake: raw?.keepAwake === true,
    };
  } catch {
    // first run
  }
  const persist = () => {
    writeFileSync(`${file}.tmp`, JSON.stringify(data), "utf8");
    renameSync(`${file}.tmp`, file);
  };
  const clean = (raw: Partial<NewAutomation>, partial: boolean) => {
    const out: Partial<NewAutomation> = {};
    if (!partial || "name" in raw) {
      const name = typeof raw.name === "string" ? raw.name.trim() : "";
      if (!name) throw new Error("Give it a name.");
      out.name = name.slice(0, NAME_MAX);
    }
    if (!partial || "agentId" in raw) {
      if (typeof raw.agentId !== "string" || !raw.agentId)
        throw new Error("Pick an agent.");
      out.agentId = raw.agentId;
    }
    if (!partial || "prompt" in raw) {
      const prompt = typeof raw.prompt === "string" ? raw.prompt.trim() : "";
      if (!prompt) throw new Error("Say what the agent should do.");
      out.prompt = prompt.slice(0, PROMPT_MAX);
    }
    if (!partial || "schedule" in raw)
      out.schedule = cleanSchedule(raw.schedule);
    if ("onLimit" in raw)
      out.onLimit = raw.onLimit === "skip" ? "skip" : "wait";
    if ("onMissed" in raw)
      out.onMissed = raw.onMissed === "run" ? "run" : "skip";
    return out;
  };

  return {
    list: () => data.items,
    keepAwake: () => data.keepAwake,
    setKeepAwake(on: boolean) {
      data.keepAwake = on;
      persist();
    },
    add(raw: NewAutomation): Automation {
      const input = clean(raw ?? {}, false) as NewAutomation;
      const item: Automation = {
        id: randomUUID(),
        ...input,
        enabled: true,
        createdAt: now().toISOString(),
        nextRunAt: nextRun(input.schedule, now()).toISOString(),
      };
      data.items = [...data.items, item];
      persist();
      return item;
    },
    update(id: string, raw: Partial<NewAutomation> & { enabled?: boolean }) {
      const patch = clean(raw ?? {}, true);
      data.items = data.items.map((a) => {
        if (a.id !== id) return a;
        const next: Automation = {
          ...a,
          ...patch,
          ...(typeof raw.enabled === "boolean" ? { enabled: raw.enabled } : {}),
        };
        // a new schedule, or switching it back on, starts counting from now
        if (patch.schedule || (raw.enabled === true && !a.enabled))
          next.nextRunAt = nextRun(next.schedule, now()).toISOString();
        return next;
      });
      persist();
    },
    /** try this one again at a set time (after a usage limit resets) */
    retryAt(id: string, at: Date) {
      data.items = data.items.map((a) =>
        a.id === id ? { ...a, nextRunAt: at.toISOString() } : a,
      );
      persist();
    },
    remove(id: string) {
      data.items = data.items.filter((a) => a.id !== id);
      persist();
    },
    /** enabled automations whose time has come */
    due(): Automation[] {
      const t = now().getTime();
      return data.items.filter(
        (a) => a.enabled && a.nextRunAt && new Date(a.nextRunAt).getTime() <= t,
      );
    },
    /** note a run and plan the next one */
    ran(
      id: string,
      result: "ok" | "skipped" | "error",
      detail = "",
      /** the run that just started turned out to fail: fix that entry */
      sameRun = false,
    ) {
      const at = now();
      data.items = data.items.map((a) => {
        if (a.id !== id) return a;
        const runs = [...(a.runs ?? [])];
        if (sameRun && runs.length)
          runs[runs.length - 1] = { ...runs[runs.length - 1], result };
        else runs.push({ at: at.toISOString(), result });
        return {
          ...a,
          lastRunAt: sameRun && a.lastRunAt ? a.lastRunAt : at.toISOString(),
          lastResult: result,
          lastDetail: detail.slice(0, 200),
          nextRunAt:
            sameRun && a.nextRunAt
              ? a.nextRunAt
              : nextRun(a.schedule, at).toISOString(),
          runs: runs.slice(-RUNS_KEPT),
        };
      });
      persist();
    },
    /** after the app was closed: don't replay missed runs, plan from now */
    catchUp() {
      const at = now();
      let changed = false;
      data.items = data.items.map((a) => {
        if (
          a.nextRunAt &&
          new Date(a.nextRunAt).getTime() < at.getTime() - 60_000
        ) {
          changed = true;
          // "run it when Kaamivo opens": leave it due, so it runs once now
          if (a.enabled && a.onMissed === "run")
            return { ...a, nextRunAt: at.toISOString() };
          return { ...a, nextRunAt: nextRun(a.schedule, at).toISOString() };
        }
        return a;
      });
      if (changed) persist();
    },
  };
}

export type Automations = ReturnType<typeof createAutomations>;
