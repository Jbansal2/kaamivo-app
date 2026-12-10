import { describe, expect, it } from "vitest";
import { createBroker, type KV } from "../src/broker";

function memoryKV(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: async (k) => data.get(k) ?? null,
    put: async (k, v) => void data.set(k, v),
  };
}

/** A pretend Composio with two users' accounts. */
function fakeComposio() {
  const seen: { method: string; path: string; body?: unknown; key?: string }[] =
    [];
  const accounts = [
    { id: "ca_mine", status: "ACTIVE", user: "", toolkit: { slug: "googlecalendar" } },
    { id: "ca_other", status: "ACTIVE", user: "kaamivo-someone-else", toolkit: { slug: "slack" } },
  ];
  const doFetch = (async (url: string, init: RequestInit = {}) => {
    const path = url.replace("https://composio.test", "");
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    seen.push({ method, path, body, key: (init.headers as Record<string, string>)["x-api-key"] });
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (method === "GET" && path.startsWith("/auth_configs")) return ok({ items: [] });
    if (method === "POST" && path === "/auth_configs")
      return ok({ auth_config: { id: "ac_cal" } });
    if (method === "POST" && path === "/connected_accounts/link") {
      accounts[0].user = body.user_id;
      return ok({ redirect_url: "https://connect.test/go", connected_account_id: "ca_mine" });
    }
    if (method === "GET" && path.startsWith("/connected_accounts?")) {
      const user = new URL(`https://x${path}`).searchParams.get("user_ids");
      return ok({ items: accounts.filter((a) => a.user === user) });
    }
    if (method === "GET" && path.startsWith("/tools?"))
      return ok({ items: [{ slug: "GOOGLECALENDAR_CREATE_EVENT", name: "Create event", description: "Make an event", input_parameters: { type: "object" } }] });
    if (method === "DELETE") return ok({});
    if (method === "POST" && path.startsWith("/tools/execute/"))
      return ok({ successful: true, data: { events: [] }, error: null });
    return new Response("{}", { status: 404 });
  }) as unknown as typeof fetch;
  return { seen, doFetch, accounts };
}

function setup() {
  const kv = memoryKV();
  const composio = fakeComposio();
  const handle = createBroker(
    {
      COMPOSIO_API_KEY: "ak_company",
      KAAMIVO_BROKER: kv,
      COMPOSIO_BASE: "https://composio.test",
      REGISTRATIONS_PER_HOUR: "3",
    },
    composio.doFetch,
  );
  const call = (method: string, path: string, token?: string, body?: unknown) =>
    handle(
      new Request(`https://broker.test${path}`, {
        method,
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          "cf-connecting-ip": "1.2.3.4",
          ...(body ? { "content-type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
    );
  return { kv, composio, call };
}

describe("broker", () => {
  it("registers an install and keeps only a hash of its token", async () => {
    const { kv, call } = setup();
    const res = await call("POST", "/v1/installations");
    expect(res.status).toBe(201);
    const { installationId, token } = await res.json();
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect([...kv.data.values()].join()).not.toContain(token);
    const self = await call("GET", "/v1/installations/self", token);
    expect(await self.json()).toEqual({ installationId });
    expect((await call("GET", "/v1/installations/self", "a".repeat(64))).status).toBe(401);
  });

  it("connects an app as this install's own Composio user", async () => {
    const { composio, call } = setup();
    const { installationId, token } = await (await call("POST", "/v1/installations")).json();
    const res = await call("POST", "/v1/connect", token, { app: "googlecalendar" });
    expect(await res.json()).toEqual({
      redirectUrl: "https://connect.test/go",
      accountId: "ca_mine",
    });
    const link = composio.seen.find((s) => s.path === "/connected_accounts/link");
    expect(link?.body).toEqual({ auth_config_id: "ac_cal", user_id: `kaamivo-${installationId}` });
    // the company key is used server side only
    expect(composio.seen.every((s) => s.key === "ak_company")).toBe(true);

    const list = await (await call("GET", "/v1/accounts", token)).json();
    expect(list.accounts).toEqual([{ id: "ca_mine", app: "googlecalendar", status: "ACTIVE" }]);
  });

  it("never touches another install's connections", async () => {
    const { composio, call } = setup();
    const { token } = await (await call("POST", "/v1/installations")).json();
    expect((await call("GET", "/v1/accounts/ca_other", token)).status).toBe(404);
    expect((await call("DELETE", "/v1/accounts/ca_other", token)).status).toBe(404);
    expect(composio.seen.some((s) => s.method === "DELETE")).toBe(false);
  });

  it("runs tools as this install, whatever user the request names", async () => {
    const { composio, call } = setup();
    const { installationId, token } = await (await call("POST", "/v1/installations")).json();
    const res = await call("POST", "/v1/tools/execute/GOOGLECALENDAR_EVENTS_LIST", token, {
      arguments: { maxResults: 5 },
      user_id: "someone-else",
    });
    expect(res.status).toBe(200);
    const run = composio.seen.find((s) => s.path.startsWith("/tools/execute/"));
    expect(run?.body).toEqual({
      user_id: `kaamivo-${installationId}`,
      arguments: { maxResults: 5 },
      version: "latest",
    });
  });

  it("lists what an app can do", async () => {
    const { call } = setup();
    const { token } = await (await call("POST", "/v1/installations")).json();
    const res = await call("GET", "/v1/tools?app=googlecalendar", token);
    expect(await res.json()).toEqual({
      tools: [{ slug: "GOOGLECALENDAR_CREATE_EVENT", name: "Create event", description: "Make an event", parameters: { type: "object" } }],
    });
    expect((await call("GET", "/v1/tools?app=../x", token)).status).toBe(400);
  });

  it("rejects bad input and limits sign-ups per address", async () => {
    const { call } = setup();
    const { token } = await (await call("POST", "/v1/installations")).json();
    expect((await call("POST", "/v1/connect", token, { app: "../etc" })).status).toBe(400);
    expect((await call("GET", "/v1/nope", token)).status).toBe(404);
    expect((await call("POST", "/v1/connect", undefined, { app: "slack" })).status).toBe(401);
    await call("POST", "/v1/installations");
    await call("POST", "/v1/installations");
    expect((await call("POST", "/v1/installations")).status).toBe(429);
  });
});
