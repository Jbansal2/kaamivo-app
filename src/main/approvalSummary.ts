/**
 * One short, plain sentence for an Allow / Deny card, e.g. "Make a
 * PowerPoint file on your Desktop" or "Send an email to sam@x.com". The full
 * command stays available under "Details".
 */

const APPS: Record<string, string> = {
  GMAIL: "Gmail",
  GOOGLEDOCS: "Google Docs",
  GOOGLECALENDAR: "Google Calendar",
  GOOGLESHEETS: "Google Sheets",
  GOOGLEDRIVE: "Google Drive",
  GITHUB: "GitHub",
  SLACK: "Slack",
  NOTION: "Notion",
  LINEAR: "Linear",
  HUBSPOT: "HubSpot",
};

const base = (path: string) =>
  path.split(/[\\/]/).filter(Boolean).pop() ?? path;

const str = (v: unknown) => (typeof v === "string" ? v : "");

const clip = (s: string, n = 60) =>
  s.length > n ? `${s.slice(0, n - 1)}…` : s;

function forCommand(cmd: string): string {
  const c = cmd.toLowerCase();
  const where = /desktop/.test(c)
    ? " on your Desktop"
    : /documents/.test(c)
      ? " in Documents"
      : "";
  const file =
    /["'\s]([\w .()-]+\.(pptx|docx|xlsx|csv|pdf|txt|md|html|png|jpg))["'\s]?/i.exec(
      cmd,
    )?.[1];
  const named = file ? ` (${file.trim()})` : "";
  if (/\bremove-item\b|\brm\s|\bdel\s|\brmdir\b|\berase\b/.test(c))
    return `Delete files${where}${named}`;
  if (/pip install|npm install|winget|choco install|install-module/.test(c))
    return "Install a program";
  if (/invoke-webrequest|\bcurl\b|\bwget\b|downloadfile/.test(c))
    return "Download something from the internet";
  if (/pptx|powerpoint/.test(c))
    return `Make a PowerPoint file${where}${named}`;
  if (/docx|\bword\b/.test(c)) return `Make a Word file${where}${named}`;
  if (/xlsx|\.csv|excel/.test(c)) return `Make a spreadsheet${where}${named}`;
  if (/\bpdf\b/.test(c)) return `Make a PDF${where}${named}`;
  if (/start-process|invoke-item|\bstart\s|explorer\.exe|\bopen\b/.test(c))
    return `Open an app or file${where}${named}`;
  if (
    /new-item|set-content|out-file|add-content|copy-item|move-item|\s>\s?\S/.test(
      c,
    )
  )
    return `Create or change a file${where}${named}`;
  if (/\bpython\b|\bnode\b|\.ps1\b|\.py\b/.test(c))
    return `Run a small script${where}`;
  if (
    /get-childitem|\bdir\b|\bls\b|getfolderpath|test-path|get-content|\bcat\b|get-item/.test(
      c,
    )
  )
    return `Look at files${where}`;
  return `Run a command on this PC${where}`;
}

function forApp(slug: string, args: Record<string, unknown>): string {
  const [head, ...rest] = slug.toUpperCase().split("_");
  const app = APPS[head] ?? head.charAt(0) + head.slice(1).toLowerCase();
  const action = rest.join(" ").toLowerCase();
  const to =
    str(args.recipient_email) ||
    str(args.to) ||
    str((args.recipients as unknown[] | undefined)?.[0]);
  const title =
    str(args.title) || str(args.summary) || str(args.subject) || str(args.name);
  if (/send.*(email|mail)|send message/.test(action))
    return `Send an email${to ? ` to ${to}` : ""}${title ? `: "${clip(title, 40)}"` : ""}`;
  if (/draft/.test(action))
    return `Save an email draft${to ? ` to ${to}` : ""}`;
  if (/create.*event|quick add/.test(action))
    return `Add ${title ? `"${clip(title, 40)}"` : "an event"} to ${app}`;
  if (/delete|remove|trash/.test(action)) return `Delete something in ${app}`;
  if (/create.*document|create doc/.test(action))
    return `Create a ${app} document${title ? ` "${clip(title, 40)}"` : ""}`;
  if (/create/.test(action))
    return `Create something in ${app}${title ? `: "${clip(title, 40)}"` : ""}`;
  if (/update|edit|insert|append|replace/.test(action))
    return `Change something in ${app}`;
  if (/get|list|find|search|fetch|read/.test(action))
    return `Look something up in ${app}`;
  return `Use ${app}: ${action}`;
}

export function summarize(
  tool: string,
  input: Record<string, unknown>,
): string {
  const short = tool.replace(/^mcp__kaamivo__/, "");
  const other = /^mcp__([^_]+(?:_[^_]+)*?)__(.+)$/.exec(tool);
  if (other && other[1] !== "kaamivo")
    return `Use ${other[1]}: ${other[2].replace(/_/g, " ")}`;
  switch (short) {
    case "Bash":
    case "PowerShell":
      return forCommand(str(input.command));
    case "Write":
      return `Create the file ${base(str(input.file_path))}`;
    case "Edit":
    case "MultiEdit":
    case "NotebookEdit":
      return `Change the file ${base(str(input.file_path) || str(input.notebook_path))}`;
    case "Read":
      return `Read the file ${base(str(input.file_path))}`;
    case "Glob":
    case "Grep":
      return "Search files on this PC";
    case "WebFetch":
      try {
        return `Open ${new URL(str(input.url)).host}`;
      } catch {
        return "Open a web page";
      }
    case "WebSearch":
      return `Search the web for "${clip(str(input.query), 40)}"`;
    case "apps_run":
      return forApp(
        str(input.tool),
        (input.arguments as Record<string, unknown>) ?? {},
      );
    case "computer_screenshot":
      return "Look at the screen";
    case "computer_click":
      return "Click on the screen";
    case "computer_type":
      return `Type "${clip(str(input.text), 40)}"`;
    case "computer_key":
      return `Press ${str(input.keys)}`;
    case "computer_scroll":
      return "Scroll the screen";
    case "vault_list":
      return "See the names of your saved logins";
    case "vault_type":
      return `Type your saved ${str(input.field) || "password"} for "${str(input.name)}"`;
    default:
      return `Use ${short}`;
  }
}
