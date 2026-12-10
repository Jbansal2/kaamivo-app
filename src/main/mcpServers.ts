import { randomUUID } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { McpServer, NewMcpServer } from "@shared/types";
import type { Encryptor } from "./secrets";

type Stored = McpServer & {
  /** encrypted JSON: { headers?: Record<string,string>, env?: Record<string,string> } */
  secret?: string;
};

const NAME = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const RESERVED = new Set(["kaamivo"]);

/** "My Notion!" -> "my-notion" (also the key Claude Code sees) */
export function serverKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** "KEY=value" lines -> object (blank lines and #comments skipped) */
export function parsePairs(
  text: string,
  sep: "=" | ":",
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of String(text ?? "").split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const at = line.indexOf(sep);
    if (at <= 0)
      throw new Error(
        `"${line.trim()}" isn't ${sep === "=" ? "KEY=value" : "Header: value"}.`,
      );
    out[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return out;
}

/**
 * MCP servers the user added (Marketplace → Apps → MCP servers). Agents on
 * "Claude (your account)" get their tools; each tool call still needs the
 * user's OK. Tokens and env values are encrypted with Windows.
 */
export function createMcpServers(dir: string, crypto: Encryptor) {
  const file = join(dir, "mcp-servers.json");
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
  const strip = ({ secret, ...s }: Stored): McpServer => ({
    ...s,
    hasSecret: !!secret,
  });
  const reveal = (s: Stored) => {
    if (!s.secret)
      return {} as {
        headers?: Record<string, string>;
        env?: Record<string, string>;
      };
    try {
      return JSON.parse(crypto.decryptString(Buffer.from(s.secret, "base64")));
    } catch {
      return {};
    }
  };

  return {
    list: (): McpServer[] => items.map(strip),

    add(raw: NewMcpServer): McpServer {
      const name = serverKey(String(raw?.name ?? ""));
      if (!NAME.test(name))
        throw new Error(
          "Give the server a short name (letters, numbers, - or _).",
        );
      if (RESERVED.has(name))
        throw new Error(
          `"${name}" is used by Kaamivo itself. Pick another name.`,
        );
      if (items.some((s) => s.name === name))
        throw new Error(`You already have a server called "${name}".`);
      const kind = raw?.kind === "stdio" ? "stdio" : "http";
      let url: string | undefined;
      let command: string | undefined;
      let args: string[] | undefined;
      if (kind === "http") {
        try {
          const u = new URL(String(raw.url ?? "").trim());
          if (
            u.protocol !== "https:" &&
            !["localhost", "127.0.0.1"].includes(u.hostname)
          )
            throw new Error("bad");
          url = u.toString();
        } catch {
          throw new Error(
            "Use the server's https:// address (or http://localhost for one on this PC).",
          );
        }
      } else {
        command = String(raw.command ?? "").trim();
        if (!command)
          throw new Error("Add the command that starts the server, e.g. npx.");
        args = (String(raw.args ?? "").match(/"[^"]*"|\S+/g) ?? []).map((a) =>
          a.replace(/^"|"$/g, ""),
        );
      }
      const headers = kind === "http" ? parsePairs(raw.headers ?? "", ":") : {};
      const env = kind === "stdio" ? parsePairs(raw.env ?? "", "=") : {};
      const hasSecret =
        Object.keys(headers).length + Object.keys(env).length > 0;
      if (hasSecret && !crypto.isEncryptionAvailable())
        throw new Error(
          "Windows encryption isn't available, so the token can't be stored safely.",
        );
      const item: Stored = {
        id: randomUUID(),
        name,
        kind,
        ...(url ? { url } : {}),
        ...(command ? { command, args } : {}),
        enabled: true,
        hasSecret,
        createdAt: new Date().toISOString(),
        ...(hasSecret
          ? {
              secret: crypto
                .encryptString(JSON.stringify({ headers, env }))
                .toString("base64"),
            }
          : {}),
      };
      items = [...items, item];
      persist();
      return strip(item);
    },

    setEnabled(id: string, enabled: boolean) {
      items = items.map((s) => (s.id === id ? { ...s, enabled } : s));
      persist();
    },

    remove(id: string) {
      items = items.filter((s) => s.id !== id);
      persist();
    },

    /** main process only: Claude Code's mcpServers entries for enabled servers */
    claudeConfig(): Record<string, unknown> {
      const out: Record<string, unknown> = {};
      for (const s of items) {
        if (!s.enabled) continue;
        const secret = reveal(s);
        out[s.name] =
          s.kind === "http"
            ? {
                type: "http",
                url: s.url,
                ...(secret.headers && Object.keys(secret.headers).length
                  ? { headers: secret.headers }
                  : {}),
              }
            : {
                command: s.command,
                args: s.args ?? [],
                ...(secret.env && Object.keys(secret.env).length
                  ? { env: secret.env }
                  : {}),
              };
      }
      return out;
    },
  };
}

export type McpServers = ReturnType<typeof createMcpServers>;
