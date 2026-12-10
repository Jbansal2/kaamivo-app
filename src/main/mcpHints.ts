/**
 * Extra instructions for MCP servers agents need to use in a special way.
 * Figma's own server (mcp.figma.com) lets an agent build real designs on
 * the Figma canvas, which the user can watch live.
 */
export const FIGMA_RULE = (name: string) => `

Figma is connected (MCP server "${name}"): you can design directly on the Figma canvas, and the user watches it happen live. When the user asks for a design, screens, a wireframe or a mockup:
1. Make the file first: use the Figma file link the user gave, or create one with ${name}'s create_new_file (a Figma Design file named after the project). Share the link at once so the user can open it and watch.
2. Build the design with use_figma, step by step: one screen (frame) per call or a few, with auto layout, real text, clear colours and spacing. Use mobile frames (390x844) for apps and desktop frames (1440x1024) for websites unless the user says otherwise.
3. After each screen, check it with get_screenshot and fix what looks wrong.
4. At the end, list the screens you made with the file link.
Never write HTML or SVG files instead of a Figma design when the user asked for Figma.`;

/** Instructions for the user's MCP servers that need them. */
export function serverHints(servers: Record<string, unknown>): string {
  let out = "";
  for (const [name, config] of Object.entries(servers)) {
    const url = (config as { url?: unknown })?.url;
    if (typeof url === "string" && /^https:\/\/mcp\.figma\.com\//i.test(url))
      out += FIGMA_RULE(name);
  }
  return out;
}
