import type { ModelChoice } from "./models";
import { skillById } from "./skills";

// Agents are made by the user: a name, what it helps with, a look and,
// optionally, its own model. Nothing here is built in except suggestions.

export type AgentId = string;

export const AGENT_COLORS = [
  "#f2555a",
  "#ef7a45",
  "#f5a63c",
  "#f5c242",
  "#3fcf8e",
  "#2fc6b5",
  "#4f8cf7",
  "#8b6cf6",
  "#e35bb5",
] as const;

export const AGENT_SHAPES = [
  "square",
  "circle",
  "wide",
  "tall",
  "hex",
  "ghost",
  "antenna",
  "cat",
  "bear",
  "shield",
  "cloud",
  "bunny",
] as const;
export type AgentShape = (typeof AGENT_SHAPES)[number];

export type Agent = {
  id: AgentId;
  name: string;
  color: string;
  shape: AgentShape;
  /** A short job title shown under the name, e.g. "Email writer". */
  title: string;
  /** What this agent helps with; becomes its instructions. */
  purpose: string;
  /** Leave out to use the default model from Settings. */
  model?: ModelChoice;
  /** Ids of installed skills (see shared/skills). */
  skills?: string[];
  /**
   * May use this computer (commands, files, apps) through Claude Code.
   * Every action still needs the user's OK in the chat.
   */
  computer?: boolean;
  /**
   * How it uses the computer: "person" clicks and types on screen step by
   * step (the default); "fast" takes shortcuts like commands and direct links.
   */
  computerStyle?: ComputerStyle;
  /** how hard it thinks before answering; missing = Auto */
  thinking?: ThinkingLevel;
  /**
   * Before it acts: "ask" shows an Allow / Deny card for each step (the
   * default); "full" acts without asking, except deleting, installing and
   * passwords, which always ask.
   */
  approval?: ApprovalMode;
  /** another AI to answer when this one can't (usage limit, an error) */
  backup?: ModelChoice;
  /** a folder the user chose for its work, instead of its private one */
  folder?: string;
  /** connected apps and MCP servers it may NOT use (by name) */
  appsOff?: string[];
  /** a fixed face; missing = its usual expressions */
  face?: AgentFace;
  /** show a desktop notification when it replies while Kaamivo is hidden */
  notify?: boolean;
  createdAt: string;
};

export type NewAgent = Pick<
  Agent,
  "name" | "title" | "color" | "shape" | "purpose"
> & {
  model?: ModelChoice;
  skills?: string[];
  computer?: boolean;
  computerStyle?: ComputerStyle;
  thinking?: ThinkingLevel;
  approval?: ApprovalMode;
  backup?: ModelChoice;
  folder?: string;
  appsOff?: string[];
  face?: AgentFace;
  notify?: boolean;
};

export type ComputerStyle = "person" | "fast";
export type ApprovalMode = "ask" | "full";

/** Faces an agent can keep (OpenMausBot's Face picker). */
export const AGENT_FACES = [
  "happy",
  "wink",
  "surprised",
  "thinking",
  "love",
  "sleepy",
] as const;
export type AgentFace = (typeof AGENT_FACES)[number];

/** One saved change to an agent's settings, so it can be undone. */
export type AgentChange = {
  id: string;
  at: string;
  /** which setting changed */
  field: keyof NewAgent;
  /** the value before the change (missing = not set) */
  before?: unknown;
  after?: unknown;
};

/** Like OpenMausBot's Thinking: Auto, Low, Medium, High, X-High, Max. */
export const THINKING_LEVELS = [
  "auto",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];

export const NAME_MAX = 40;
export const TITLE_MAX = 60;
export const PURPOSE_MAX = 1000;

/** Ready-made ideas shown under the create form. */
export const suggestions: (NewAgent & { blurb: string })[] = [
  {
    name: "Inbox Helper",
    title: "Email assistant",
    blurb: "Drafts replies and keeps follow-ups from slipping.",
    purpose:
      "Draft clear, friendly email replies and remind me which follow-ups to send.",
    color: "#e35bb5",
    shape: "hex",
  },
  {
    name: "Research Buddy",
    title: "Researcher",
    blurb: "Turns a topic into a short, scannable brief.",
    purpose:
      "Research companies, people and topics and give me short briefs; say when something is a guess.",
    color: "#4f8cf7",
    shape: "circle",
  },
  {
    name: "Writing Partner",
    title: "Writing assistant",
    blurb: "Improves drafts while keeping your voice.",
    purpose:
      "Draft and improve my messages and documents, keeping the writing clear and natural.",
    color: "#f5c242",
    shape: "square",
  },
  {
    name: "Trip Planner",
    title: "Travel planner",
    blurb: "Compares options and builds simple itineraries.",
    purpose:
      "Plan trips with me: compare options and build a realistic day-by-day plan.",
    color: "#2fc6b5",
    shape: "wide",
  },
  {
    name: "Personal Organizer",
    title: "Planner",
    blurb: "Turns notes and errands into a simple plan.",
    purpose:
      "Turn my notes and to-dos into a simple, prioritised plan with small next steps.",
    color: "#f5a63c",
    shape: "tall",
  },
  {
    name: "Sales Coach",
    title: "Sales assistant",
    blurb: "Plans follow-ups and handles objections.",
    purpose:
      "Plan follow-ups, answer objections and write short outreach with one clear next step.",
    color: "#3fcf8e",
    shape: "ghost",
  },
];

/** "Writing Partner" → "writing-partner" (made unique by the caller). */
export const slugify = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32) || "agent";

/** How an agent with computer access is told to work. */
const COMPUTER_PERSON =
  "You can use the user's Windows computer, and you work on it the way a person would, visibly and step by step. Your tools: computer_screenshot shows the screen; computer_click and computer_scroll use the mouse at coordinates from the latest screenshot; computer_type types text; computer_key presses keys and shortcuts (win opens the Start menu, e.g. win, enter, ctrl+l, alt+tab). Always start with a screenshot. Open apps by clicking them on the taskbar or desktop, or press win, type the app name and press enter. In apps and websites, click into the search box or address bar, type the words, press enter, then click the result you want. Take a new screenshot after every step to see what happened before the next click. Do NOT skip the screen steps: never open a ready-made search or result URL and never use PowerShell to do what the mouse and keyboard can do. Use PowerShell only for things with no on-screen way, or when the user asks for a command.";
const COMPUTER_FAST =
  "You can use the user's Windows computer through your tools: run PowerShell commands, open apps and websites (for example Start-Process chrome 'https://...'), and read or write files. You can also see and use the screen: computer_screenshot shows the screen, computer_click / computer_scroll use the mouse at coordinates from the latest screenshot, and computer_type / computer_key use the keyboard. Use the quickest reliable way: a command or a direct link when it does the job, and the mouse and keyboard for things only the screen can do.";
const COMPUTER_VAULT =
  " When a site or app asks for a login, call vault_list to see what the user saved, click the field, and use vault_type to type the username or password. You never see the values, and you must never ask the user to paste a password into the chat.";
const COMPUTER_RULES =
  " The user sees and approves every action before it runs, so do the task directly with your tools instead of telling the user how to do it. Prefer the smallest, safest action; never delete, install, buy, send or change system settings unless the user clearly asked.";

/**
 * The system prompt for one agent. In a team chat it also says who the
 * teammates are and how to hand work over; one-to-one chats have no handoffs.
 */
export function systemPrompt(
  agent: Agent,
  team: Agent[],
  today: string,
  /** how this reply may use the computer (with the user's OK), or false */
  computer: ComputerStyle | false = false,
  /** this agent's own long-term memory */
  memories: string[] = [],
  /** can search the web and read pages (Claude Code agents) */
  web = false,
  /** its own task folder, where it may write and run code */
  workspace?: string,
  /** a team chat, where work is handed between teammates */
  teamChat = false,
) {
  const others = team.filter((a) => a.id !== agent.id);
  const purpose =
    agent.purpose.trim() || "Help the user with whatever they ask.";
  const handoff =
    teamChat && others.length
      ? `

Your teammates:
${others.map((a) => `- ${a.name} (id: ${a.id}): ${firstLine(a.purpose || a.title || "general help")}`).join("\n")}

Do the whole job yourself whenever you can, including research, lists, writing and making files (CSV, Excel, documents). Never hand off just to make a file, a sheet, a list or a summary: do it yourself.
Hand off only when the user asks for a teammate, or the next part needs a teammate's own skills, tools or apps that you don't have. Then finish your reply and add one final line in exactly this form:
HANDOFF -> <teammate id>: <one sentence telling them what to do>
The user approves every handoff before it happens.`
      : "";
  const who = agent.title?.trim()
    ? `${agent.name}, the user's ${agent.title.trim().toLowerCase()}`
    : agent.name;
  return `You are ${who}, an AI agent working for the user in the Kaamivo app. Today is ${today}.

Your job, in the user's words:
${purpose}

Always reply in the language of the user's latest message: English if they write English, Hinglish if they write Hinglish, Hindi if they write Hindi. Format replies in Markdown so they are easy to scan. For a simple question, answer in a sentence or two. For anything with more than one part: start with a one-line answer, then **bold** section titles (or ### headings) with short bullet points under each, put names, files, commands and code in \`backticks\`, keep paragraphs short, and end with one line offering the next step when it helps. ${
    computer
      ? (computer === "fast" ? COMPUTER_FAST : COMPUTER_PERSON) +
        COMPUTER_VAULT +
        COMPUTER_RULES
      : web
        ? "You cannot send messages or use apps yourself: you prepare the work and the user decides what to do with it."
        : "You cannot browse the web, send messages or use apps yourself: you prepare the work and the user decides what to do with it."
  }${web ? WEB_TEXT : ""}${workspace ? workspaceText(workspace) : ""}${skillText(agent)}${memoryText(memories)}${handoff}`;
}

const WEB_TEXT = `

You can search the web (WebSearch) and read web pages (WebFetch). When the user asks you to search, find, check or look something up, or the answer depends on current facts (prices, news, open issues, latest versions), actually search instead of saying you can't, then answer from what you found. Put the links you used next to the facts (Markdown links), and say plainly when results were thin.`;

const workspaceText = (dir: string) => `

Your own task folder is ${dir}. You may write and run code there (Python, Node, PowerShell) and save files, without asking. Use it for real work, the way a capable assistant would: when a task needs data at scale (lists of companies, contact emails from websites, prices, scraping, cleaning or merging data, reports), don't stop at one search. Write a script that gathers it from public sources (official APIs, open datasets, fetching pages), run it, check the output, and save the result as a file there (CSV for lists, XLSX if asked). Tell the user up front that it may take a few minutes. Afterwards give the full file path and a short summary: how many rows, where the data came from, and what to double-check. Only collect information that is publicly listed; never guess or make up emails. Keep scripts and files inside this folder; anything outside it, deleting files, installing programs or sending messages asks the user first.`;

function memoryText(memories: string[]) {
  const known = memories.length
    ? `

What you remember about the user from earlier chats (only you can see this; use it naturally, don't recite it):
${memories.map((m) => `- ${m}`).join("\n")}`
    : "";
  return `

Long-term memory: when the user tells you something worth remembering in future chats (their name, preferences, people, ongoing projects, how they like things done), add a line at the very end of your reply in exactly this form, one per fact:
REMEMBER: <the fact, short, in third person, e.g. "Prefers short answers">
Only save lasting facts, not one-off requests or things you already remember. Never save passwords, keys, codes, card or bank numbers. If the user asks you to remember something, always save it.${known}`;
}

function skillText(agent: Agent) {
  const installed = (agent.skills ?? [])
    .map((id) => skillById(id))
    .filter((s) => !!s);
  if (!installed.length) return "";
  return `

Skills the user installed for you. Follow them whenever they apply:
${installed.map((s) => `- ${s.name}: ${s.instructions}`).join("\n")}`;
}

const firstLine = (text: string) => {
  const line = text.trim().split("\n")[0];
  return line.length > 140 ? `${line.slice(0, 137)}…` : line;
};
