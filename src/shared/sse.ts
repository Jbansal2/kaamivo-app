// Server-sent events, as streamed by the Anthropic, OpenAI and Gemini APIs.

export type SseEvent = { event?: string; data: string };

/**
 * Incremental SSE parser: feed it chunks of text as they arrive and it
 * returns every complete event. Handles events split across chunks and
 * both \n and \r\n line endings.
 */
export function createSseParser() {
  let buffer = "";
  return (chunk: string): SseEvent[] => {
    buffer += chunk;
    const events: SseEvent[] = [];
    const blocks = buffer.split(/\r?\n\r?\n/);
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      let event: string | undefined;
      const data: string[] = [];
      for (const line of block.split(/\r?\n/)) {
        if (!line || line.startsWith(":")) continue;
        const colon = line.indexOf(":");
        const field = colon === -1 ? line : line.slice(0, colon);
        let value = colon === -1 ? "" : line.slice(colon + 1);
        if (value.startsWith(" ")) value = value.slice(1);
        if (field === "event") event = value;
        else if (field === "data") data.push(value);
      }
      if (data.length) events.push({ event, data: data.join("\n") });
    }
    return events;
  };
}

/** Text added by one streamed event, per provider. Throws on API errors. */
export function textFromEvent(
  /** the wire format: most providers speak OpenAI's */
  provider: "anthropic" | "openai" | "gemini",
  ev: SseEvent,
): string {
  if (ev.data === "[DONE]") return "";
  let json: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    json = JSON.parse(ev.data);
  } catch {
    return "";
  }
  if (json?.error || ev.event === "error") {
    const message = json?.error?.message ?? "The AI service returned an error.";
    throw new Error(message);
  }
  if (provider === "anthropic") {
    return json.type === "content_block_delta" &&
      json.delta?.type === "text_delta"
      ? (json.delta.text ?? "")
      : "";
  }
  if (provider === "openai") {
    return json.choices?.[0]?.delta?.content ?? "";
  }
  const parts = json.candidates?.[0]?.content?.parts ?? [];
  return parts
    .map((p: { text?: string; thought?: boolean }) =>
      p.thought ? "" : (p.text ?? ""),
    )
    .join("");
}

/**
 * Token counts in a streamed event, if it carries any (Anthropic sends
 * them at the start and end, OpenAI in a last chunk, Gemini on every chunk).
 */
export function usageFromEvent(
  provider: "anthropic" | "openai" | "gemini",
  ev: SseEvent,
): { input?: number; output?: number } | null {
  let json: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    json = JSON.parse(ev.data);
  } catch {
    return null;
  }
  const n = (v: unknown) => (typeof v === "number" && v >= 0 ? v : undefined);
  if (provider === "anthropic") {
    const u =
      json?.type === "message_start" ? json.message?.usage : json?.usage;
    if (
      !u ||
      (json?.type !== "message_start" && json?.type !== "message_delta")
    )
      return null;
    const input =
      n(u.input_tokens) === undefined
        ? undefined
        : (n(u.input_tokens) ?? 0) +
          (n(u.cache_read_input_tokens) ?? 0) +
          (n(u.cache_creation_input_tokens) ?? 0);
    return { input, output: n(u.output_tokens) };
  }
  if (provider === "openai") {
    const u = json?.usage;
    return u
      ? { input: n(u.prompt_tokens), output: n(u.completion_tokens) }
      : null;
  }
  const u = json?.usageMetadata;
  return u
    ? {
        input: n(u.promptTokenCount),
        output:
          (n(u.candidatesTokenCount) ?? 0) + (n(u.thoughtsTokenCount) ?? 0),
      }
    : null;
}
