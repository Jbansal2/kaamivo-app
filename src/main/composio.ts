/**
 * Connected apps through Composio (https://composio.dev), the way MausBot
 * does it. Composio runs verified sign-in apps for 250+ services (Google
 * Calendar, Gmail, Slack, Notion, GitHub, ...), so a user only presses
 * Connect: Composio's hosted page opens in the browser, they sign in to the
 * app and allow access, and Composio keeps the connection.
 *
 * Kaamivo needs one Composio project key (Settings → AI → Other services).
 * REST API v3.1, header x-api-key. No SDK.
 */

export const COMPOSIO_BASE = "https://backend.composio.dev/api/v3.1";

/** Marketplace app name -> Composio toolkit slug ("Google Calendar" -> "googlecalendar"). */
export function toolkitSlug(app: string): string {
  const special: Record<string, string> = {
    "Microsoft Teams": "microsoft_teams",
    "Google Calendar": "googlecalendar",
    "Google Drive": "googledrive",
    "Google Docs": "googledocs",
    "Google Sheets": "googlesheets",
    "Outlook Calendar": "outlook",
  };
  return special[app] ?? app.toLowerCase().replace(/[^a-z0-9]/g, "");
}

type Fetch = typeof fetch;

export type AppTool = {
  slug: string;
  name: string;
  description: string;
  parameters: unknown;
};

type ConnectedAccount = {
  id: string;
  status: string;
  toolkit?: { slug?: string };
};

export function createComposio({
  apiKey,
  userId,
  fetch: doFetch = fetch,
  base = COMPOSIO_BASE,
}: {
  apiKey: () => string | undefined;
  /** this person's id at Composio (one per Kaamivo install) */
  userId: () => string;
  fetch?: Fetch;
  base?: string;
}) {
  const authConfigs = new Map<string, string>(); // slug -> auth config id

  async function call<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const key = apiKey();
    if (!key)
      throw new Error(
        "Add a Composio key in Settings → AI → Other services to connect apps.",
      );
    const res = await doFetch(`${base}${path}`, {
      method,
      headers: {
        "x-api-key": key,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = {};
    }
    if (!res.ok) {
      const msg =
        (data as { error?: { message?: string }; message?: string })?.error
          ?.message ?? (data as { message?: string })?.message;
      if (res.status === 401)
        throw new Error(
          "Composio didn't accept the key. Check it in Settings.",
        );
      throw new Error(
        msg
          ? `Composio: ${msg}`
          : `Composio returned an error (${res.status}).`,
      );
    }
    return data as T;
  }

  const items = <T>(data: unknown): T[] =>
    Array.isArray(data)
      ? (data as T[])
      : Array.isArray((data as { items?: unknown })?.items)
        ? (data as { items: T[] }).items
        : [];

  /** A Composio-managed sign-in config for this toolkit (reused or made once). */
  async function authConfigFor(slug: string): Promise<string> {
    const cached = authConfigs.get(slug);
    if (cached) return cached;
    const list = await call<unknown>(
      "GET",
      `/auth_configs?toolkit_slug=${encodeURIComponent(slug)}`,
    );
    const found = items<{
      id?: string;
      toolkit?: { slug?: string };
      is_composio_managed?: boolean;
      auth_config?: { id?: string; is_composio_managed?: boolean };
    }>(list).find((c) => {
      const managed =
        c.is_composio_managed ?? c.auth_config?.is_composio_managed;
      return c.toolkit?.slug === slug && managed !== false;
    });
    const existing = found?.id ?? found?.auth_config?.id;
    if (existing) {
      authConfigs.set(slug, existing);
      return existing;
    }
    const made = await call<{ auth_config?: { id?: string }; id?: string }>(
      "POST",
      "/auth_configs",
      {
        toolkit: { slug },
        auth_config: {
          type: "use_composio_managed_auth",
          credentials: {},
          restrict_to_following_tools: [],
        },
      },
    );
    const id = made.auth_config?.id ?? made.id;
    if (!id) throw new Error("Composio couldn't set up this app.");
    authConfigs.set(slug, id);
    return id;
  }

  async function accounts(): Promise<ConnectedAccount[]> {
    const data = await call<unknown>(
      "GET",
      `/connected_accounts?user_ids=${encodeURIComponent(userId())}&statuses=ACTIVE`,
    );
    return items<ConnectedAccount>(data).filter((a) => a.status === "ACTIVE");
  }

  return {
    ready: () => !!apiKey(),

    /** toolkit slugs this person has connected */
    async connectedSlugs(): Promise<Set<string>> {
      return new Set(
        (await accounts())
          .map((a) => a.toolkit?.slug)
          .filter((s): s is string => !!s),
      );
    },

    /**
     * Opens Composio's sign-in page for the app and waits until the
     * connection is ACTIVE (or fails, times out, or is cancelled).
     */
    async connect(
      app: string,
      openUrl: (url: string) => Promise<void> | void,
      {
        signal,
        timeoutMs = 5 * 60_000,
        pollMs = 2000,
      }: { signal?: AbortSignal; timeoutMs?: number; pollMs?: number } = {},
    ): Promise<void> {
      const slug = toolkitSlug(app);
      const authConfigId = await authConfigFor(slug);
      const link = await call<{
        redirect_url?: string;
        connected_account_id?: string;
      }>("POST", "/connected_accounts/link", {
        auth_config_id: authConfigId,
        user_id: userId(),
      });
      if (!link.redirect_url || !link.connected_account_id)
        throw new Error("Composio didn't give a sign-in link.");
      await openUrl(link.redirect_url);

      const end = Date.now() + timeoutMs;
      for (;;) {
        if (signal?.aborted) throw new Error(`${app} sign-in was cancelled.`);
        if (Date.now() > end)
          throw new Error(`${app} sign-in timed out. Try again.`);
        await new Promise((r) => setTimeout(r, pollMs));
        const account = await call<{ status?: string; status_reason?: string }>(
          "GET",
          `/connected_accounts/${encodeURIComponent(link.connected_account_id)}`,
        );
        if (account.status === "ACTIVE") return;
        if (
          account.status &&
          ["FAILED", "EXPIRED", "REVOKED", "INACTIVE"].includes(account.status)
        )
          throw new Error(
            `${app} wasn't connected${account.status_reason ? `: ${account.status_reason}` : "."}`,
          );
      }
    },

    /** removes every connection this person has for the app */
    async disconnect(app: string): Promise<void> {
      const slug = toolkitSlug(app);
      for (const a of await accounts())
        if (a.toolkit?.slug === slug)
          await call(
            "DELETE",
            `/connected_accounts/${encodeURIComponent(a.id)}`,
          );
    },

    /** what an app can do (tool slugs, descriptions, input schemas) */
    async listTools(app: string): Promise<AppTool[]> {
      const data = await call<unknown>(
        "GET",
        `/tools?toolkit_slug=${encodeURIComponent(toolkitSlug(app))}&limit=200`,
      );
      return items<{
        slug?: string;
        name?: string;
        description?: string;
        input_parameters?: unknown;
      }>(data)
        .filter((t) => t.slug)
        .map((t) => ({
          slug: t.slug!,
          name: t.name ?? t.slug!,
          description: String(t.description ?? "").slice(0, 400),
          parameters: t.input_parameters ?? {},
        }));
    },

    /** run one Composio tool for this person (e.g. GOOGLECALENDAR_EVENTS_LIST) */
    async execute(
      tool: string,
      args: Record<string, unknown>,
    ): Promise<{ data: unknown; error?: string | null; successful?: boolean }> {
      return call("POST", `/tools/execute/${encodeURIComponent(tool)}`, {
        user_id: userId(),
        arguments: args,
        version: "latest",
      });
    },
  };
}

export type Composio = ReturnType<typeof createComposio>;
