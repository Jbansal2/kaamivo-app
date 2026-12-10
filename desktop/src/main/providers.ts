import { providerById, type ProviderId } from "@shared/models";
import { createSseParser, textFromEvent, usageFromEvent } from "@shared/sse";

export type Turn = { role: "user" | "assistant"; text: string };

export type ReplyRequest = {
  provider: ProviderId;
  model: string;
  apiKey: string;
  system: string;
  turns: Turn[];
  maxTokens?: number;
  signal?: AbortSignal;
  onText?: (text: string) => void;
  /** test/dev only: send requests to a local fake server instead */
  baseUrl?: string;
  /** which chat reply this is (for computer-use approvals) */
  requestId?: string;
  /** may use the computer, asking the user before every action */
  computer?: boolean;
  /** a tool started or finished (Claude Code only) */
  onStep?: (step: import("@shared/types").Step) => void;
  /** the agent's own task folder: it may write and run code there */
  workspace?: string;
  /** the agent replying (for its "Always allow" rules) */
  agentId?: string;
  /** Claude Code's --effort (low … max); missing = its own default (Auto) */
  effort?: string;
  /** the reply's real token counts, when the service reports them */
  onTokens?: (tokens: { input: number; output: number }) => void;
};

const BUILT_IN_BASE: Partial<Record<ProviderId, string>> = {
  anthropic: "https://api.anthropic.com",
  openai: "https://api.openai.com",
  gemini: "https://generativelanguage.googleapis.com",
};

/** Where a provider's API lives; OpenAI-style ones carry their own. */
function baseFor(provider: ProviderId): string {
  const info = providerById(provider);
  return BUILT_IN_BASE[provider] ?? info?.base ?? "";
}

/** Providers want alternating turns that start with the user. */
export function normaliseTurns(turns: Turn[]): Turn[] {
  const out: Turn[] = [];
  for (const turn of turns) {
    const text = turn.text.trim();
    if (!text) continue;
    const last = out[out.length - 1];
    if (last && last.role === turn.role) last.text += `\n\n${text}`;
    else out.push({ role: turn.role, text });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

function buildRequest(req: ReplyRequest): { url: string; init: RequestInit } {
  const base = (req.baseUrl ?? baseFor(req.provider)).replace(/\/$/, "");
  const api = providerById(req.provider)?.api ?? "openai";
  const turns = normaliseTurns(req.turns);
  const maxTokens = req.maxTokens ?? 4096;
  if (api === "anthropic") {
    return {
      url: `${base}/v1/messages`,
      init: {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": req.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: req.model,
          max_tokens: maxTokens,
          system: req.system,
          stream: true,
          messages: turns.map((t) => ({ role: t.role, content: t.text })),
        }),
      },
    };
  }
  if (api === "openai") {
    // OpenAI itself wants max_completion_tokens; OpenAI-style providers
    // (Grok, Mistral, DeepSeek, OpenRouter, ...) take max_tokens
    const own = req.provider === "openai";
    return {
      url: own ? `${base}/v1/chat/completions` : `${base}/chat/completions`,
      init: {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${req.apiKey}`,
        },
        body: JSON.stringify({
          model: req.model,
          stream: true,
          // ask for the token count at the end (providers known to support it)
          ...(own || req.provider === "openrouter"
            ? { stream_options: { include_usage: true } }
            : {}),
          ...(own
            ? { max_completion_tokens: maxTokens }
            : { max_tokens: maxTokens }),
          messages: [
            { role: "system", content: req.system },
            ...turns.map((t) => ({ role: t.role, content: t.text })),
          ],
        }),
      },
    };
  }
  return {
    url: `${base}/v1beta/models/${encodeURIComponent(req.model)}:streamGenerateContent?alt=sse`,
    init: {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": req.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        generationConfig: { maxOutputTokens: maxTokens },
        contents: turns.map((t) => ({
          role: t.role === "assistant" ? "model" : "user",
          parts: [{ text: t.text }],
        })),
      }),
    },
  };
}

/** Turns an HTTP failure into a message a person can act on. */
export function friendlyError(status: number, body: string): string {
  let detail = "";
  try {
    const parsed = JSON.parse(body);
    // Gemini sometimes wraps the error in an array
    const message = (Array.isArray(parsed) ? parsed[0] : parsed)?.error
      ?.message;
    if (typeof message === "string") detail = message.slice(0, 300);
  } catch {
    // not JSON; fall back to the status code
  }
  if (status === 401 || status === 403)
    return "The API key was rejected. Check it in Settings.";
  if (status === 404)
    return `That model wasn't found. Pick another model in Settings.${detail ? ` (${detail})` : ""}`;
  if (status === 429)
    return "The AI service is busy or your plan's limit was reached. Try again in a moment.";
  if (status >= 500)
    return "The AI service is having trouble right now. Try again in a moment.";
  return detail || `The AI service returned an error (${status}).`;
}

/** Streams one reply, calling onText for each piece. Resolves with the full text. */
export async function streamReply(req: ReplyRequest): Promise<string> {
  const { url, init } = buildRequest(req);
  const api = providerById(req.provider)?.api;
  const wire = api === "anthropic" || api === "gemini" ? api : "openai";
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: req.signal });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new Error(
      "Couldn't reach the AI service. Check your internet connection.",
      {
        cause: error,
      },
    );
  }
  if (!res.ok || !res.body) {
    throw new Error(
      friendlyError(res.status, await res.text().catch(() => "")),
    );
  }
  const parse = createSseParser();
  const decoder = new TextDecoder();
  const reader = res.body.getReader();
  let full = "";
  const tokens = { input: 0, output: 0 };
  let counted = false;
  const take = (event: Parameters<typeof textFromEvent>[1]) => {
    const text = textFromEvent(wire, event);
    if (text) {
      full += text;
      req.onText?.(text);
    }
    const u = usageFromEvent(wire, event);
    if (u) {
      counted = true;
      // services report running totals, so keep the biggest number seen
      if (u.input !== undefined) tokens.input = Math.max(tokens.input, u.input);
      if (u.output !== undefined)
        tokens.output = Math.max(tokens.output, u.output);
    }
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    for (const event of parse(decoder.decode(value, { stream: true })))
      take(event);
  }
  for (const event of parse(decoder.decode() + "\n\n")) take(event);
  if (counted) req.onTokens?.(tokens);
  return full;
}
