import { createHash, randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

/**
 * "Sign in with OpenRouter" (OAuth PKCE, https://openrouter.ai/docs/use-cases/oauth-pkce).
 *
 * 1. Make a one-time verifier and its SHA-256 challenge.
 * 2. Listen on this PC only (127.0.0.1 and ::1) on a free port.
 * 3. Open OpenRouter's sign-in page in the browser with
 *    callback_url=http://localhost:PORT/callback.
 * 4. When the browser comes back with ?code=..., swap it (plus the verifier)
 *    for an API key. The key never touches the window; the caller stores it
 *    encrypted.
 */

const base64url = (buf: Buffer) =>
  buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export type LoginDeps = {
  /** opens the sign-in page in the user's browser */
  openUrl: (url: string) => Promise<void> | void;
  fetch?: typeof fetch;
  /** gives up after this long (default 5 minutes) */
  timeoutMs?: number;
  /** test only: where the sign-in page and key exchange live */
  authUrl?: string;
  keysUrl?: string;
  signal?: AbortSignal;
};

const PAGE = (title: string, body: string) =>
  `<!doctype html><meta charset="utf-8"><title>${title}</title>` +
  `<body style="font:16px system-ui;background:#111;color:#eee;display:grid;place-items:center;height:100vh;margin:0">` +
  `<div style="text-align:center"><h1 style="font-size:22px">${title}</h1><p>${body}</p></div></body>`;

export async function loginWithOpenRouter(deps: LoginDeps): Promise<string> {
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash("sha256").update(verifier).digest());
  const state = base64url(randomBytes(16));
  const doFetch = deps.fetch ?? fetch;

  const servers: Server[] = [];
  let finish!: (code: string) => void;
  let fail!: (error: Error) => void;
  const gotCode = new Promise<string>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });

  const handler = (
    req: import("node:http").IncomingMessage,
    res: import("node:http").ServerResponse,
  ) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/callback") {
      res.writeHead(404).end();
      return;
    }
    const code = url.searchParams.get("code");
    if (!code || url.searchParams.get("state") !== state) {
      res
        .writeHead(400, { "content-type": "text/html; charset=utf-8" })
        .end(
          PAGE("Sign-in didn't finish", "Go back to Kaamivo and try again."),
        );
      fail(
        new Error(
          "OpenRouter sign-in was cancelled or didn't match. Try again.",
        ),
      );
      return;
    }
    res
      .writeHead(200, { "content-type": "text/html; charset=utf-8" })
      .end(
        PAGE(
          "You're signed in",
          "You can close this tab and go back to Kaamivo.",
        ),
      );
    finish(code);
  };

  // first server picks the port; the second listens on the same port for IPv6
  const first = createServer(handler);
  await new Promise<void>((resolve, reject) => {
    first.once("error", reject);
    first.listen(0, "127.0.0.1", () => resolve());
  });
  servers.push(first);
  const port = (first.address() as AddressInfo).port;
  const second = createServer(handler);
  await new Promise<void>((resolve) => {
    second.once("error", () => resolve()); // no IPv6 here: fine
    second.listen(port, "::1", () => {
      servers.push(second);
      resolve();
    });
  });

  const closeAll = () => {
    for (const s of servers) {
      s.closeAllConnections?.();
      s.close();
    }
  };
  const timer = setTimeout(
    () => fail(new Error("Sign-in timed out. Try again.")),
    deps.timeoutMs ?? 5 * 60_000,
  );
  const onAbort = () => fail(new Error("Sign-in was cancelled."));
  deps.signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const auth = new URL(deps.authUrl ?? "https://openrouter.ai/auth");
    auth.searchParams.set("callback_url", `http://localhost:${port}/callback`);
    auth.searchParams.set("code_challenge", challenge);
    auth.searchParams.set("code_challenge_method", "S256");
    auth.searchParams.set("state", state);
    auth.searchParams.set("key_label", "Kaamivo desktop");
    await deps.openUrl(auth.toString());

    const code = await gotCode;
    const res = await doFetch(
      deps.keysUrl ?? "https://openrouter.ai/api/v1/auth/keys",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          code,
          code_verifier: verifier,
          code_challenge_method: "S256",
        }),
      },
    );
    if (!res.ok) {
      throw new Error(
        res.status === 403
          ? "OpenRouter didn't accept the sign-in (it may have expired). Try again."
          : `OpenRouter sign-in failed (${res.status}). Try again.`,
      );
    }
    const data = (await res.json()) as { key?: unknown };
    if (typeof data.key !== "string" || !data.key)
      throw new Error("OpenRouter didn't send a key back. Try again.");
    return data.key;
  } finally {
    clearTimeout(timer);
    deps.signal?.removeEventListener("abort", onAbort);
    closeAll();
  }
}
