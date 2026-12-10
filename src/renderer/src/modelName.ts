/** "claude-sonnet-5-5" -> "Claude Sonnet 5.5", "gpt-5.2-mini" -> "GPT 5.2 Mini" */
export function modelName(id: string): string {
  const parts = id.split(/[-_\s]+/).filter(Boolean);
  const out: string[] = [];
  for (const part of parts) {
    const prev = out[out.length - 1];
    if (/^\d+$/.test(part) && prev && /\d$/.test(prev) && !prev.includes(".")) {
      out[out.length - 1] = `${prev}.${part}`;
    } else if (/^gpt$/i.test(part)) {
      out.push("GPT");
    } else {
      out.push(part.charAt(0).toUpperCase() + part.slice(1));
    }
  }
  return out.join(" ") || id;
}
