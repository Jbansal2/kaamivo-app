import type { AgentId } from "./agents";

const HANDOFF_LINE =
  /^\s*\**HANDOFF\**\s*(?:->|→|:)\s*([^:\n]+?)\s*:\s*(.+?)\s*$/i;

/**
 * Splits an agent's reply into the visible text and an optional handoff
 * request on one of its last lines ("HANDOFF -> writing-partner: polish it").
 * The target can be a teammate's id or name. Handoffs to unknown agents or
 * to the agent itself are ignored.
 */
export function extractHandoff(
  text: string,
  self: AgentId,
  team: { id: AgentId; name: string }[],
): { text: string; handoff?: { to: AgentId; note: string } } {
  const lines = text.trimEnd().split("\n");
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 3); i--) {
    const match = lines[i].match(HANDOFF_LINE);
    if (!match) continue;
    const target = match[1]
      .replace(/[<>*`"']/g, "")
      .trim()
      .toLowerCase();
    const agent = team.find(
      (a) => a.id === target || a.name.toLowerCase() === target,
    );
    if (!agent || agent.id === self) return { text };
    const visible = [...lines.slice(0, i), ...lines.slice(i + 1)]
      .join("\n")
      .trimEnd();
    return { text: visible, handoff: { to: agent.id, note: match[2] } };
  }
  return { text };
}
