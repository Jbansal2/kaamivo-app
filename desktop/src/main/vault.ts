import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { NewVaultItem, VaultItem } from "@shared/types";
import type { Encryptor } from "./secrets";

type Stored = VaultItem & { secret: string };

const NAME_MAX = 80;
const SECRET_MAX = 4000;

/**
 * The Vault: logins and secrets agents can use without ever reading them.
 * Each secret is encrypted with Windows (safeStorage, like API keys) and saved
 * in vault.json. Only the main process decrypts, and only to type a secret
 * into the screen for an agent after the user allowed it.
 */
export function createVault(dir: string, crypto: Encryptor) {
  const file = join(dir, "vault.json");
  let items: Stored[] = [];
  try {
    const raw = JSON.parse(readFileSync(file, "utf8"));
    items = Array.isArray(raw) ? raw : [];
  } catch {
    items = [];
  }
  const persist = () => {
    writeFileSync(`${file}.tmp`, JSON.stringify(items), "utf8");
    renameSync(`${file}.tmp`, file);
  };
  const strip = ({ secret: _secret, ...item }: Stored): VaultItem => item; // eslint-disable-line @typescript-eslint/no-unused-vars
  const clean = (v: unknown, max: number) =>
    typeof v === "string" ? v.trim().slice(0, max) : "";

  function add(raw: NewVaultItem): VaultItem {
    const kind = raw?.kind === "login" ? "login" : "secret";
    const name = clean(raw?.name, NAME_MAX);
    const secret = typeof raw?.secret === "string" ? raw.secret : "";
    if (!name) throw new Error("Give it a name.");
    if (!secret)
      throw new Error(
        kind === "login" ? "Add the password." : "Add the secret.",
      );
    if (secret.length > SECRET_MAX) throw new Error("That secret is too long.");
    if (!crypto.isEncryptionAvailable())
      throw new Error(
        "Windows encryption isn't available, so this can't be stored safely.",
      );
    if (items.some((i) => i.name.toLowerCase() === name.toLowerCase()))
      throw new Error(`You already have something called "${name}".`);
    const item: Stored = {
      id: randomUUID(),
      kind,
      name,
      ...(kind === "login"
        ? {
            username: clean(raw.username, 200),
            site: clean(raw.site, 300),
          }
        : {}),
      createdAt: new Date().toISOString(),
      secret: crypto.encryptString(secret).toString("base64"),
    };
    items = [...items, item];
    persist();
    return strip(item);
  }

  return {
    list: (): VaultItem[] => items.map(strip),
    add,
    /** "KEY=value" lines; skips comments and blanks. Returns what was added. */
    addEnv(text: string): VaultItem[] {
      const added: VaultItem[] = [];
      for (const line of String(text ?? "").split(/\r?\n/)) {
        const m =
          /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)\s*$/.exec(
            line,
          );
        if (!m || line.trim().startsWith("#")) continue;
        const value = m[2].replace(/^(['"])(.*)\1$/, "$2");
        if (!value || items.some((i) => i.name === m[1])) continue;
        added.push(add({ kind: "secret", name: m[1], secret: value }));
      }
      if (!added.length)
        throw new Error("No new KEY=value lines found in that text.");
      return added;
    },
    remove(id: string) {
      items = items.filter((i) => i.id !== id);
      persist();
    },
    /** main process only: the plain secret, found by its name */
    reveal(name: string): { item: VaultItem; secret: string } | null {
      const found = items.find(
        (i) => i.name.toLowerCase() === String(name).trim().toLowerCase(),
      );
      if (!found) return null;
      try {
        return {
          item: strip(found),
          secret: crypto.decryptString(Buffer.from(found.secret, "base64")),
        };
      } catch {
        return null;
      }
    },
  };
}

export type Vault = ReturnType<typeof createVault>;
