import { createHash, randomBytes } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";

/**
 * "Connect Google Calendar": Google's sign-in for installed apps
 * (OAuth 2.0 with PKCE and a loopback redirect to 127.0.0.1).
 *
 * The app owner creates ONE "Desktop app" OAuth client in Google Cloud and
 * builds Kaamivo with its id (MAIN_VITE_GOOGLE_CLIENT_ID in .env at the repo root).
 * Every user then just presses Connect: Google's own page opens in their
 * browser, they pick an account and allow access, and Kaamivo gets a
 * refresh token it keeps encrypted on their PC. Kaamivo never sees their
 * Google password.
 */

export type GoogleClient = { clientId: string; clientSecret?: string };

export type GoogleTokens = {
  email: string;
  refreshToken: string;
  accessToken: string;
  /** ms since epoch */
  expiresAt: number;
  scopes: string[];
};

/** Which Google permission each app in the Marketplace asks for. */
export const GOOGLE_APPS: Record<string, string[]> = {
  "Google Calendar": ["https://www.googleapis.com/auth/calendar.events"],
};

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";

const base64url = (buf: Buffer) =>
  buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

/** The email inside Google's id_token (it came straight from Google over TLS). */
export function emailFromIdToken(idToken: unknown): string {
  if (typeof idToken !== "string") return "";
  try {
    const payload = JSON.parse(
      Buffer.from(idToken.split(".")[1] ?? "", "base64url").toString("utf8"),
    );
    return typeof payload.email === "string" ? payload.email : "";
  } catch {
    return "";
  }
}

const PAGE = (title: string, body: string) =>
  `<!doctype html><meta charset="utf-8"><title>${title}</title>` +
  `<body style="font:16px system-ui;background:#111;color:#eee;display:grid;place-items:center;height:100vh;margin:0">` +
  `<div style="text-align:center"><h1 style="font-size:22px">${title}</h1><p>${body}</p></div></body>`;

export async function connectGoogle({
  client,
  scopes,
  openUrl,
  fetch: doFetch = fetch,
  signal,
  timeoutMs = 5 * 60_000,
  authUrl = AUTH_URL,
  tokenUrl = TOKEN_URL,
}: {
  client: GoogleClient;
  scopes: string[];
  openUrl: (url: string) => Promise<void> | void;
  fetch?: typeof fetch;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** tests only */
  authUrl?: string;
  tokenUrl?: string;
}): Promise<GoogleTokens> {
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(createHash("sha256").update(verifier).digest());
  const state = base64url(randomBytes(16));

  let finish!: (code: string) => void;
  let fail!: (error: Error) => void;
  const gotCode = new Promise<string>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });

  const server: Server = createServer(
    (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (url.pathname !== "/") {
        res.writeHead(404).end();
        return;
      }
      const code = url.searchParams.get("code");
      const denied = url.searchParams.get("error");
      if (!code || url.searchParams.get("state") !== state) {
        res
          .writeHead(400, { "content-type": "text/html; charset=utf-8" })
          .end(PAGE("Not connected", "Go back to Kaamivo and try again."));
        fail(
          new Error(
            denied === "access_denied"
              ? "Google access wasn't allowed."
              : "Google sign-in didn't finish. Try again.",
          ),
        );
        return;
      }
      res
        .writeHead(200, { "content-type": "text/html; charset=utf-8" })
        .end(
          PAGE("Connected", "You can close this tab and go back to Kaamivo."),
        );
      finish(code);
    },
  );
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const redirectUri = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const timer = setTimeout(
    () => fail(new Error("Google sign-in timed out. Try again.")),
    timeoutMs,
  );
  const onAbort = () => fail(new Error("Google sign-in was cancelled."));
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const auth = new URL(authUrl);
    auth.searchParams.set("client_id", client.clientId);
    auth.searchParams.set("redirect_uri", redirectUri);
    auth.searchParams.set("response_type", "code");
    auth.searchParams.set("scope", ["openid", "email", ...scopes].join(" "));
    auth.searchParams.set("code_challenge", challenge);
    auth.searchParams.set("code_challenge_method", "S256");
    auth.searchParams.set("state", state);
    // a refresh token, so the connection lasts until the user disconnects
    auth.searchParams.set("access_type", "offline");
    auth.searchParams.set("prompt", "consent");
    await openUrl(auth.toString());

    const code = await gotCode;
    const body = new URLSearchParams({
      code,
      client_id: client.clientId,
      code_verifier: verifier,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      ...(client.clientSecret ? { client_secret: client.clientSecret } : {}),
    });
    const res = await doFetch(tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const data = (await res.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (!res.ok || typeof data.access_token !== "string")
      throw new Error(
        `Google didn't accept the sign-in${typeof data.error_description === "string" ? `: ${data.error_description}` : ""}.`,
      );
    if (typeof data.refresh_token !== "string")
      throw new Error("Google didn't give a lasting connection. Try again.");
    const granted =
      typeof data.scope === "string" ? data.scope.split(" ") : scopes;
    const missing = scopes.filter((s) => !granted.includes(s));
    if (missing.length)
      throw new Error(
        "Calendar access wasn't ticked on Google's page. Connect again and allow it.",
      );
    return {
      email: emailFromIdToken(data.id_token),
      refreshToken: data.refresh_token,
      accessToken: data.access_token,
      expiresAt:
        Date.now() +
        (typeof data.expires_in === "number" ? data.expires_in : 3600) * 1000,
      scopes: granted,
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
    server.closeAllConnections?.();
    server.close();
  }
}

/** A fresh access token from a saved refresh token. */
export async function refreshGoogle(
  client: GoogleClient,
  refreshToken: string,
  doFetch: typeof fetch = fetch,
  tokenUrl = TOKEN_URL,
): Promise<{ accessToken: string; expiresAt: number }> {
  const res = await doFetch(tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: client.clientId,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      ...(client.clientSecret ? { client_secret: client.clientSecret } : {}),
    }).toString(),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof data.access_token !== "string")
    throw new Error(
      "The Google connection has expired. Connect Google Calendar again.",
    );
  return {
    accessToken: data.access_token,
    expiresAt:
      Date.now() +
      (typeof data.expires_in === "number" ? data.expires_in : 3600) * 1000,
  };
}

/** Tell Google to forget the connection (best effort). */
export async function revokeGoogle(
  token: string,
  doFetch: typeof fetch = fetch,
): Promise<void> {
  await doFetch(REVOKE_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }).toString(),
  }).catch(() => undefined);
}
