import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { providers, type ProviderId } from "@shared/models";
import type { KeyStatus } from "@shared/types";

/** The bits of Electron's safeStorage we use (easy to fake in tests). */
export type Encryptor = {
  isEncryptionAvailable(): boolean;
  encryptString(text: string): Buffer;
  decryptString(data: Buffer): string;
};

/**
 * API keys, encrypted with the operating system's own protection (DPAPI on
 * Windows) and stored in the app's data folder. Keys never reach the window:
 * only the main process reads them, to call the AI provider.
 */
export function createSecrets(dir: string, crypto: Encryptor) {
  const file = join(dir, "keys.json");
  let saved: Partial<Record<ProviderId, string>> = {};
  try {
    saved = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    saved = {};
  }
  const persist = () => {
    writeFileSync(`${file}.tmp`, JSON.stringify(saved), "utf8");
    renameSync(`${file}.tmp`, file);
  };

  return {
    status(): KeyStatus {
      return Object.fromEntries(
        providers.map((p) => [p.id, typeof saved[p.id] === "string"]),
      ) as KeyStatus;
    },
    set(provider: ProviderId, key: string) {
      const clean = key.trim();
      if (!clean || clean.length > 400 || /\s/.test(clean))
        throw new Error("That doesn't look like an API key.");
      if (!crypto.isEncryptionAvailable())
        throw new Error(
          "Windows encryption isn't available, so the key can't be stored safely.",
        );
      saved[provider] = crypto.encryptString(clean).toString("base64");
      persist();
    },
    remove(provider: ProviderId) {
      delete saved[provider];
      persist();
    },
    get(provider: ProviderId): string | undefined {
      const value = saved[provider];
      if (!value) return undefined;
      try {
        return crypto.decryptString(Buffer.from(value, "base64"));
      } catch {
        return undefined;
      }
    },
  };
}

export type Secrets = ReturnType<typeof createSecrets>;
