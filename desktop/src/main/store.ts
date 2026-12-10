import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentId } from "@shared/agents";
import { defaultModel, providerById, type ModelChoice } from "@shared/models";
import type { Account, ChatMessage, Settings } from "@shared/types";

/** Keeps at most this many messages per agent on disk. */
export const MAX_SAVED_MESSAGES = 500;

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

/** Write to a temporary file first so a crash never leaves half a file. */
function writeJson(file: string, value: unknown) {
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2), "utf8");
  renameSync(tmp, file);
}

const isChoice = (c: unknown): c is ModelChoice =>
  !!c &&
  typeof c === "object" &&
  !!providerById((c as ModelChoice).provider) &&
  typeof (c as ModelChoice).model === "string" &&
  (c as ModelChoice).model.trim().length > 0 &&
  (c as ModelChoice).model.length < 120;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanAccount(raw: unknown): Account | null {
  if (!raw || typeof raw !== "object") return null;
  const { name, email } = raw as Partial<Account>;
  if (typeof email !== "string" || email.length > 254) return null;
  const cleanEmail = email.trim().toLowerCase();
  if (!EMAIL.test(cleanEmail)) return null;
  const cleanName = typeof name === "string" ? name.trim().slice(0, 80) : "";
  return { name: cleanName || cleanEmail.split("@")[0], email: cleanEmail };
}

export function cleanSettings(raw: Partial<Settings> | undefined): Settings {
  return {
    defaultModel: isChoice(raw?.defaultModel)
      ? {
          provider: raw.defaultModel.provider,
          model: raw.defaultModel.model.trim(),
        }
      : defaultModel,
    onboarded: raw?.onboarded === true,
    account: cleanAccount(raw?.account),
  };
}

export function createStore(dir: string) {
  mkdirSync(dir, { recursive: true });
  const settingsFile = join(dir, "settings.json");
  const chatsFile = join(dir, "conversations.json");

  let settings = cleanSettings(readJson<Partial<Settings>>(settingsFile, {}));
  // no prototype, so an agent id can never collide with a built-in property
  const chats: Record<AgentId, ChatMessage[]> = Object.create(null);
  const saved = readJson<unknown>(chatsFile, {});
  if (saved && typeof saved === "object" && !Array.isArray(saved))
    Object.assign(chats, saved);

  return {
    getSettings: () => settings,
    updateSettings(patch: Partial<Settings>) {
      settings = cleanSettings({ ...settings, ...patch });
      writeJson(settingsFile, settings);
      return settings;
    },
    /** every saved chat, by agent */
    allHistory: (): Record<AgentId, ChatMessage[]> => ({ ...chats }),
    history: (agent: AgentId): ChatMessage[] =>
      Array.isArray(chats[agent]) ? chats[agent] : [],
    saveHistory(agent: AgentId, messages: ChatMessage[]) {
      chats[agent] = messages.slice(-MAX_SAVED_MESSAGES);
      writeJson(chatsFile, chats);
    },
    clear(agent: AgentId) {
      delete chats[agent];
      writeJson(chatsFile, chats);
    },
  };
}

export type Store = ReturnType<typeof createStore>;
