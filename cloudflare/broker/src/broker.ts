/**
 * Kaamivo connected-apps broker (a Cloudflare Worker).
 *
 * Holds Kaamivo's Composio project key so the desktop app never ships it.
 * Each Kaamivo install registers once and gets its own secret token; with it
 * the install can connect apps, see its own connections and run app tools,
 * always as its own Composio user. It can never reach another install's
 * connections.
 *
 *   POST   /v1/installations            -> { installationId, token }
 *   GET    /v1/installations/self       -> { installationId }
 *   POST   /v1/connect                  { app: "googlecalendar" } -> { redirectUrl, accountId }
 *   GET    /v1/accounts                 -> { accounts: [{ id, app, status }] }
 *   GET    /v1/accounts/:id             -> { id, app, status }
 *   DELETE /v1/accounts/:id             -> { ok: true }
 *   GET    /v1/tools?app=googlecalendar -> { tools: [{ slug, name, description, parameters }] }
 *   POST   /v1/tools/execute/:tool      { arguments } -> Composio's result
 */

/** The bit of Cloudflare KV this uses. */
export type KV = {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number },
  ): Promise<void>;
};

export type Env = {
  /** Kaamivo's Composio project key (wrangler secret put COMPOSIO_API_KEY) */
  COMPOSIO_API_KEY: string;
  /** installations, tokens (hashed) and cached auth configs */
  KAAMIVO_BROKER: KV;
  /** registrations allowed per IP address per hour (default 20) */
  REGISTRATIONS_PER_HOUR?: string;
  /** tests only */
  COMPOSIO_BASE?: string;
};

type Installation = { id: string; userId: string; createdAt: string };

const COMPOSIO = "https://backend.composio.dev/api/v3.1";
const SLUG = /^[a-z0-9_]{2,60}$/;
const TOOL = /^[A-Z0-9_]{3,120}$/;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });
const fail = (status: number, message: string) =>
  json({ error: message }, status);

const hex = (buf: ArrayBuffer) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function sha256(text: string) {
  return hex(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
}
function randomToken(bytes = 32) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return hex(a.buffer);
}

export function createBroker(env: Env, doFetch: typeof fetch = fetch) {
  const base = env.COMPOSIO_BASE ?? COMPOSIO;

  async function composio<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ ok: boolean; status: number; data: T }> {
    const res = await doFetch(`${base}${path}`, {
      method,
      headers: {
        "x-api-key": env.COMPOSIO_API_KEY,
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
    return { ok: res.ok, status: res.status, data: data as T };
  }
  const items = <T>(data: unknown): T[] =>
    Array.isArray(data)
      ? (data as T[])
      : Array.isArray((data as { items?: unknown })?.items)
        ? (data as { items: T[] }).items
        : [];

  async function installationFor(req: Request): Promise<Installation | null> {
    const auth = req.headers.get("authorization") ?? "";
    const token = /^Bearer ([a-f0-9]{64})$/.exec(auth)?.[1];
    if (!token) return null;
    const raw = await env.KAAMIVO_BROKER.get(`tok:${await sha256(token)}`);
    return raw ? (JSON.parse(raw) as Installation) : null;
  }

  /** Composio's own words for a failed call (never contains the key) */
  const why = (r: { status: number; data: unknown }) => {
    const d = r.data as {
      error?: { message?: string } | string;
      message?: string;
    };
    const msg =
      (typeof d?.error === "string" ? d.error : d?.error?.message) ??
      d?.message;
    return `Composio ${r.status}${msg ? `: ${String(msg).slice(0, 300)}` : ""}`;
  };
  let lastProblem = "";

  async function authConfigFor(slug: string): Promise<string | null> {
    const cached = await env.KAAMIVO_BROKER.get(`ac:${slug}`);
    if (cached) return cached;
    const list = await composio<unknown>(
      "GET",
      `/auth_configs?toolkit_slug=${encodeURIComponent(slug)}`,
    );
    if (!list.ok) lastProblem = why(list);
    const found = items<{
      id?: string;
      toolkit?: { slug?: string };
      is_composio_managed?: boolean;
    }>(list.data).find(
      (c) => c.toolkit?.slug === slug && c.is_composio_managed !== false,
    );
    let id = found?.id;
    if (!id) {
      const made = await composio<{ auth_config?: { id?: string } }>(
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
      id = made.data.auth_config?.id;
      if (!id) lastProblem = why(made);
    }
    if (!id) return null;
    await env.KAAMIVO_BROKER.put(`ac:${slug}`, id);
    return id;
  }

  type Account = {
    id: string;
    status: string;
    toolkit?: { slug?: string };
  };
  /** this install's accounts at Composio (any status) */
  async function accountsOf(inst: Installation): Promise<Account[]> {
    const res = await composio<unknown>(
      "GET",
      `/connected_accounts?user_ids=${encodeURIComponent(inst.userId)}`,
    );
    return items<Account>(res.data);
  }
  const view = (a: Account) => ({
    id: a.id,
    app: a.toolkit?.slug ?? "",
    status: a.status,
  });

  async function register(req: Request): Promise<Response> {
    // a light limit so nobody can mint endless installs from one address
    const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
    const hour = Math.floor(Date.now() / 3_600_000);
    const key = `rate:${await sha256(ip)}:${hour}`;
    const count = Number((await env.KAAMIVO_BROKER.get(key)) ?? "0");
    const limit = Number(env.REGISTRATIONS_PER_HOUR ?? "20");
    if (count >= limit) return fail(429, "Too many new installs. Try later.");
    await env.KAAMIVO_BROKER.put(key, String(count + 1), {
      expirationTtl: 7200,
    });

    const id = crypto.randomUUID();
    const token = randomToken();
    const inst: Installation = {
      id,
      userId: `kaamivo-${id}`,
      createdAt: new Date().toISOString(),
    };
    await env.KAAMIVO_BROKER.put(
      `tok:${await sha256(token)}`,
      JSON.stringify(inst),
    );
    return json({ installationId: id, token }, 201);
  }

  return async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const route = `${req.method} ${url.pathname}`;
    if (!env.COMPOSIO_API_KEY)
      return fail(503, "Connected apps aren't set up on this broker.");

    if (route === "POST /v1/installations") return register(req);

    const inst = await installationFor(req);
    if (!inst) return fail(401, "Unknown install. Register again.");

    if (route === "GET /v1/installations/self")
      return json({ installationId: inst.id });

    if (route === "POST /v1/connect") {
      const body = (await req.json().catch(() => ({}))) as { app?: unknown };
      const slug = typeof body.app === "string" ? body.app : "";
      if (!SLUG.test(slug)) return fail(400, "Unknown app.");
      const authConfigId = await authConfigFor(slug);
      if (!authConfigId)
        return fail(
          502,
          `This app can't be connected right now. (${lastProblem || "no sign-in config"})`,
        );
      const link = await composio<{
        redirect_url?: string;
        connected_account_id?: string;
      }>("POST", "/connected_accounts/link", {
        auth_config_id: authConfigId,
        user_id: inst.userId,
      });
      if (!link.ok || !link.data.redirect_url)
        return fail(502, `Couldn't start the sign-in. (${why(link)})`);
      return json({
        redirectUrl: link.data.redirect_url,
        accountId: link.data.connected_account_id,
      });
    }

    if (route === "GET /v1/tools") {
      // what an app can do, so agents know which tool to run
      const slug = url.searchParams.get("app") ?? "";
      if (!SLUG.test(slug)) return fail(400, "Unknown app.");
      const res = await composio<unknown>(
        "GET",
        `/tools?toolkit_slug=${encodeURIComponent(slug)}&limit=200`,
      );
      if (!res.ok) return fail(502, `Couldn't list the tools. (${why(res)})`);
      return json({
        tools: items<{
          slug?: string;
          name?: string;
          description?: string;
          input_parameters?: unknown;
        }>(res.data)
          .filter((t) => t.slug)
          .map((t) => ({
            slug: t.slug,
            name: t.name ?? t.slug,
            description: String(t.description ?? "").slice(0, 400),
            parameters: t.input_parameters ?? {},
          })),
      });
    }

    if (route === "GET /v1/accounts")
      return json({ accounts: (await accountsOf(inst)).map(view) });

    const account = /^\/v1\/accounts\/([A-Za-z0-9_-]{1,80})$/.exec(
      url.pathname,
    )?.[1];
    if (account && (req.method === "GET" || req.method === "DELETE")) {
      // only this install's own accounts
      const mine = (await accountsOf(inst)).find((a) => a.id === account);
      if (!mine) return fail(404, "No such connection.");
      if (req.method === "GET") return json(view(mine));
      const del = await composio(
        "DELETE",
        `/connected_accounts/${encodeURIComponent(account)}`,
      );
      return del.ok ? json({ ok: true }) : fail(502, "Couldn't disconnect.");
    }

    const tool = /^\/v1\/tools\/execute\/([A-Z0-9_]+)$/.exec(url.pathname)?.[1];
    if (tool && req.method === "POST") {
      if (!TOOL.test(tool)) return fail(400, "Unknown tool.");
      const body = (await req.json().catch(() => ({}))) as {
        arguments?: unknown;
      };
      const args =
        body.arguments && typeof body.arguments === "object"
          ? body.arguments
          : {};
      // the user is always this install, whatever the request says
      const run = await composio("POST", `/tools/execute/${tool}`, {
        user_id: inst.userId,
        arguments: args,
        version: "latest",
      });
      return json(run.data, run.ok ? 200 : 502);
    }

    return fail(404, "Not found.");
  };
}
