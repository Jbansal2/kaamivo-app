import { toolkitSlug, type AppTool } from "./composio";

/**
 * Connected apps through Kaamivo's own broker (broker/ in this repo), the way
 * MausBot does it: the broker holds the Composio key, so users add nothing.
 * Each install registers once and keeps its token encrypted on the PC.
 * Same shape as the own-key Composio client, so the rest of the app doesn't
 * care which one is in use.
 */
export function createBrokerClient({
  url,
  token,
  saveToken,
  fetch: doFetch = fetch,
}: {
  /** e.g. https://kaamivo-broker.example.workers.dev ("" when not set up) */
  url: string;
  token: () => string | undefined;
  saveToken: (token: string) => void;
  fetch?: typeof fetch;
}) {
  const base = url.replace(/\/+$/, "");

  async function register(): Promise<string> {
    const res = await doFetch(`${base}/v1/installations`, { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { token?: string };
    if (!res.ok || !data.token)
      throw new Error(
        "Couldn't reach Kaamivo's connection service. Try again.",
      );
    saveToken(data.token);
    return data.token;
  }

  async function call<T>(
    method: string,
    path: string,
    body?: unknown,
    retry = true,
  ): Promise<T> {
    if (!base) throw new Error("Kaamivo's connection service isn't set up.");
    const current = token() ?? (await register());
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${current}`,
          ...(body ? { "content-type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new Error(
        "Couldn't reach Kaamivo's connection service. Check your internet.",
      );
    }
    // the broker forgot this install: register again once
    if (res.status === 401 && retry) {
      await register();
      return call<T>(method, path, body, false);
    }
    const data = (await res.json().catch(() => ({}))) as T & {
      error?: string;
    };
    if (!res.ok)
      throw new Error(
        data?.error ?? `Kaamivo's connection service failed (${res.status}).`,
      );
    return data;
  }

  type Account = { id: string; app: string; status: string };
  const accounts = async () =>
    (await call<{ accounts?: Account[] }>("GET", "/v1/accounts")).accounts ??
    [];

  return {
    ready: () => !!base,

    async connectedSlugs(): Promise<Set<string>> {
      return new Set(
        (await accounts())
          .filter((a) => a.status === "ACTIVE")
          .map((a) => a.app),
      );
    },

    async connect(
      app: string,
      openUrl: (url: string) => Promise<void> | void,
      {
        signal,
        timeoutMs = 5 * 60_000,
        pollMs = 2000,
      }: { signal?: AbortSignal; timeoutMs?: number; pollMs?: number } = {},
    ): Promise<void> {
      const started = await call<{ redirectUrl?: string; accountId?: string }>(
        "POST",
        "/v1/connect",
        { app: toolkitSlug(app) },
      );
      if (!started.redirectUrl || !started.accountId)
        throw new Error("Couldn't start the sign-in. Try again.");
      await openUrl(started.redirectUrl);
      const end = Date.now() + timeoutMs;
      for (;;) {
        if (signal?.aborted) throw new Error(`${app} sign-in was cancelled.`);
        if (Date.now() > end)
          throw new Error(`${app} sign-in timed out. Try again.`);
        await new Promise((r) => setTimeout(r, pollMs));
        let status: string;
        try {
          status = (
            await call<Account>(
              "GET",
              `/v1/accounts/${encodeURIComponent(started.accountId)}`,
            )
          ).status;
        } catch {
          continue; // not listed yet: keep waiting
        }
        if (status === "ACTIVE") return;
        if (["FAILED", "EXPIRED", "REVOKED", "INACTIVE"].includes(status))
          throw new Error(`${app} wasn't connected.`);
      }
    },

    async disconnect(app: string): Promise<void> {
      const slug = toolkitSlug(app);
      for (const a of await accounts())
        if (a.app === slug)
          await call("DELETE", `/v1/accounts/${encodeURIComponent(a.id)}`);
    },

    async listTools(app: string): Promise<AppTool[]> {
      return (
        (
          await call<{ tools?: AppTool[] }>(
            "GET",
            `/v1/tools?app=${encodeURIComponent(toolkitSlug(app))}`,
          )
        ).tools ?? []
      );
    },

    async execute(
      tool: string,
      args: Record<string, unknown>,
    ): Promise<{ data: unknown; error?: string | null; successful?: boolean }> {
      return call("POST", `/v1/tools/execute/${encodeURIComponent(tool)}`, {
        arguments: args,
      });
    },
  };
}

export type BrokerClient = ReturnType<typeof createBrokerClient>;
