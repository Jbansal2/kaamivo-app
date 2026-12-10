import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Encryptor } from "./secrets";

/** What the window may know about a connected app. */
export type ConnectionInfo = { email: string; connectedAt: string };

type Stored = ConnectionInfo & { scopes: string[]; token: string };

/**
 * Apps the user connected (Google Calendar, ...). The lasting sign-in token
 * is encrypted with Windows, like API keys, and never reaches the window.
 */
export function createConnections(dir: string, crypto: Encryptor) {
  const file = join(dir, "connections.json");
  let saved: Record<string, Stored> = Object.create(null);
  try {
    const raw = JSON.parse(readFileSync(file, "utf8"));
    if (raw && typeof raw === "object") Object.assign(saved, raw);
  } catch {
    saved = Object.create(null);
  }
  const persist = () => {
    writeFileSync(`${file}.tmp`, JSON.stringify(saved), "utf8");
    renameSync(`${file}.tmp`, file);
  };
  const servicesFile = join(dir, "services.json");
  let services: Record<string, string> = Object.create(null);
  try {
    const raw = JSON.parse(readFileSync(servicesFile, "utf8"));
    if (raw && typeof raw === "object") Object.assign(services, raw);
  } catch {
    services = Object.create(null);
  }
  const persistServices = () => {
    writeFileSync(`${servicesFile}.tmp`, JSON.stringify(services), "utf8");
    renameSync(`${servicesFile}.tmp`, servicesFile);
  };

  return {
    status(): Record<string, ConnectionInfo> {
      return Object.fromEntries(
        Object.entries(saved).map(([app, c]) => [
          app,
          { email: c.email, connectedAt: c.connectedAt },
        ]),
      );
    },
    save(
      app: string,
      info: { email: string; scopes: string[]; token: string },
    ) {
      if (!crypto.isEncryptionAvailable())
        throw new Error(
          "Windows encryption isn't available, so the connection can't be stored safely.",
        );
      saved[app] = {
        email: info.email,
        scopes: info.scopes,
        connectedAt: new Date().toISOString(),
        token: crypto.encryptString(info.token).toString("base64"),
      };
      persist();
    },
    /** main process only: the lasting token, to get fresh access */
    token(app: string): string | undefined {
      const c = saved[app];
      if (!c) return undefined;
      try {
        return crypto.decryptString(Buffer.from(c.token, "base64"));
      } catch {
        return undefined;
      }
    },
    remove(app: string) {
      delete saved[app];
      persist();
    },
    /** keys for services Kaamivo itself uses (e.g. Composio), encrypted */
    setServiceKey(service: string, key: string) {
      const clean = key.trim();
      if (!clean || clean.length > 400 || /\s/.test(clean))
        throw new Error("That doesn't look like a key.");
      if (!crypto.isEncryptionAvailable())
        throw new Error(
          "Windows encryption isn't available, so the key can't be stored safely.",
        );
      services[service] = crypto.encryptString(clean).toString("base64");
      persistServices();
    },
    serviceKey(service: string): string | undefined {
      const v = services[service];
      if (!v) return undefined;
      try {
        return crypto.decryptString(Buffer.from(v, "base64"));
      } catch {
        return undefined;
      }
    },
    removeServiceKey(service: string) {
      delete services[service];
      persistServices();
    },
    /** this install's id at connection services, made once */
    userId(): string {
      if (!services.__userId) {
        services.__userId = `kaamivo-${randomUUID()}`;
        persistServices();
      }
      return services.__userId;
    },
  };
}

export type Connections = ReturnType<typeof createConnections>;
