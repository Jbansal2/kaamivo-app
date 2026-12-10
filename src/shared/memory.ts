/** Longest single memory, in characters. */
export const MEMORY_MAX = 300;
/** A task taught with /learn holds its steps, so it may be longer. */
export const TASK_MEMORY_MAX = 1200;
/** How many memories one agent keeps; the oldest go first. */
export const MEMORY_LIMIT = 100;

const REMEMBER_LINE = /^\s*\**REMEMBER\**\s*(?:->|→|:)\s*(.+?)\s*$/i;

/**
 * Pulls "REMEMBER: <fact>" lines out of an agent's reply. The rest is the
 * text the user sees; the facts go into that agent's own memory.
 */
export function extractMemories(text: string): {
  text: string;
  memories: string[];
} {
  const memories: string[] = [];
  const kept = text.split("\n").filter((line) => {
    const match = line.match(REMEMBER_LINE);
    if (!match) return true;
    const fact = match[1].replace(/^[*\s"'`]+|[*\s"'`]+$/g, "");
    if (fact)
      memories.push(
        fact.slice(0, /^task\b/i.test(fact) ? TASK_MEMORY_MAX : MEMORY_MAX),
      );
    return false;
  });
  return { text: kept.join("\n").trimEnd(), memories };
}

/** Hides REMEMBER lines while a reply is still streaming in. */
export const hideMemoryLines = (text: string) =>
  text
    .split("\n")
    .filter((line) => !/^\s*\**REMEMBER\**\s*(?:->|→|:)/i.test(line))
    .join("\n");
