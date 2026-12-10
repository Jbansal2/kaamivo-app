import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import { homedir } from "node:os";
import {
  basename,
  extname,
  isAbsolute,
  join,
  normalize,
  parse,
  resolve,
} from "node:path";
import type { FileInfo } from "@shared/files";

/**
 * Only real files inside the person's own folder (Desktop, Documents, …)
 * can be shown or opened from a reply, never system files.
 */
export function safeFile(raw: unknown, home = homedir()): FileInfo | null {
  if (typeof raw !== "string" || !isAbsolute(raw)) return null;
  const path = resolve(normalize(raw));
  const root = resolve(home);
  if (
    !path.toLowerCase().startsWith(`${root.toLowerCase()}\\`) &&
    !path.toLowerCase().startsWith(`${root.toLowerCase()}/`)
  )
    return null;
  // never hand out programs or scripts to open with one click
  const ext = extname(path).slice(1).toLowerCase();
  if (/^(exe|bat|cmd|com|ps1|vbs|js|msi|lnk|scr|reg|jar)$/.test(ext))
    return null;
  try {
    const st = statSync(path);
    if (!st.isFile()) return null;
    return { path, name: basename(path), size: st.size, ext };
  } catch {
    return null;
  }
}

/** Biggest file that can be attached to a message. */
export const MAX_ATTACH_BYTES = 50 * 1024 * 1024;

/** A file the user picked in the Attach files dialog (any folder). */
export function pickedFile(raw: unknown): FileInfo | null {
  if (typeof raw !== "string" || !isAbsolute(raw)) return null;
  const path = resolve(normalize(raw));
  try {
    const st = statSync(path);
    if (!st.isFile() || st.size > MAX_ATTACH_BYTES) return null;
    return {
      path,
      name: basename(path),
      size: st.size,
      ext: extname(path).slice(1).toLowerCase(),
    };
  } catch {
    return null;
  }
}

/**
 * Copies attached files into the agent's task folder (attachments/), so it
 * can read them there without asking. Returns the copies' paths.
 */
export function copyAttachments(paths: string[], workspace: string): string[] {
  const dir = join(workspace, "attachments");
  mkdirSync(dir, { recursive: true });
  const out: string[] = [];
  for (const p of paths) {
    const file = pickedFile(p);
    if (!file) continue;
    const { name, ext } = parse(file.name);
    let target = join(dir, file.name);
    for (let i = 2; existsSync(target); i++)
      target = join(dir, `${name} (${i})${ext}`);
    try {
      copyFileSync(file.path, target);
      out.push(target);
    } catch {
      // unreadable: skip it
    }
  }
  return out;
}

const TEXT_EXT =
  /^(txt|md|csv|tsv|json|jsonl|xml|html?|css|js|ts|tsx|jsx|py|java|c|cpp|h|cs|go|rs|rb|php|sql|yaml|yml|toml|ini|log|sh|ps1|bat)$/;
const INLINE_MAX = 40_000;

/**
 * The note added to a message with attachments. Claude Code agents open the
 * files themselves; other models get small text files pasted in.
 */
export function attachmentNote(paths: string[], canOpenFiles: boolean): string {
  if (!paths.length) return "";
  const lines = paths.map((p) => {
    const ext = extname(p).slice(1).toLowerCase();
    if (canOpenFiles || !TEXT_EXT.test(ext)) return `- ${p}`;
    try {
      const st = statSync(p);
      if (st.size > INLINE_MAX)
        return `- ${p} (too long to include; only its name is shared)`;
      const body = readFileSync(p, "utf8");
      const fence = "```";
      return `- ${p}\n\n${fence}${ext}\n${body}\n${fence}`;
    } catch {
      return `- ${p}`;
    }
  });
  const where = canOpenFiles
    ? ", saved in your task folder; open and use them"
    : "";
  return `\n\n[Attached files${where}]\n${lines.join("\n")}`;
}
