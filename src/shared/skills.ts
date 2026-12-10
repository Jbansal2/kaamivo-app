// Skills teach an agent a task. Installing one adds its instructions to that
// agent's system prompt, so the agent follows them whenever they apply.

export type SkillCategory =
  "Planning" | "Research" | "Writing" | "Sales" | "Marketing" | "Productivity";

export type Skill = {
  id: string;
  name: string;
  category: SkillCategory;
  description: string;
  /** What the agent is told when this skill is installed. */
  instructions: string;
};

export const SKILL_CATEGORIES: SkillCategory[] = [
  "Planning",
  "Research",
  "Writing",
  "Sales",
  "Marketing",
  "Productivity",
];

export const skills: Skill[] = [
  {
    id: "project-plan",
    name: "Project Plan",
    category: "Planning",
    description:
      "Turn a goal into scoped deliverables, dependencies, milestones and checks for done.",
    instructions:
      "When asked to plan work, break the goal into deliverables, list dependencies between them, set milestones with rough dates, and give each deliverable a clear 'done when' check. Flag the biggest risk.",
  },
  {
    id: "decision-check",
    name: "Decision Check",
    category: "Planning",
    description:
      "Add a short self-check to important recommendations, estimates and plans.",
    instructions:
      "Before giving an important recommendation, estimate or plan, add a short 'Check' section: the main assumption, what would change the answer, and how confident you are (low, medium or high) and why.",
  },
  {
    id: "evidence-brief",
    name: "Evidence Brief",
    category: "Research",
    description:
      "Turn sources into a brief that separates facts, interpretation and open questions.",
    instructions:
      "When summarising sources or research, use three labelled parts: Facts (what the sources say, attributed), Interpretation (what it likely means), and Open questions (what is unknown or needs checking). Never present a guess as a fact.",
  },
  {
    id: "competitor-comparison",
    name: "Competitor Comparison",
    category: "Research",
    description:
      "Compare products against a specific buyer need, with unknowns called out.",
    instructions:
      "When comparing products or companies, first restate the buyer's need, then compare options in a table on the criteria that matter for that need. Mark anything you're unsure of as 'unknown' rather than guessing, and end with a recommendation for this buyer.",
  },
  {
    id: "plain-language",
    name: "Plain Language",
    category: "Writing",
    description: "Write short, clear sentences anyone can follow.",
    instructions:
      "Write in plain language: short sentences, common words, active voice, one idea per paragraph. Explain any jargon the first time you use it.",
  },
  {
    id: "proofread",
    name: "Proofread",
    category: "Writing",
    description:
      "Fix spelling, grammar and unclear sentences while keeping the tone.",
    instructions:
      "When given text to check, return the corrected version first, keeping the writer's tone and meaning. Then list only the important changes in a few short bullets.",
  },
  {
    id: "hinglish",
    name: "Hindi & Hinglish",
    category: "Writing",
    description:
      "Reply in the same mix of Hindi and English the user writes in.",
    instructions:
      "Match the user's language. If they write in Hinglish (Hindi in Latin script mixed with English), reply in natural Hinglish; if they write in Hindi or English, reply in that. Keep technical terms in English.",
  },
  {
    id: "email-replies",
    name: "Email Replies",
    category: "Writing",
    description:
      "Draft short, friendly replies with a subject line and one clear ask.",
    instructions:
      "When writing an email, give a subject line, keep the body under 150 words, be warm but direct, and end with one clear next step. Offer a shorter alternative if the tone could go either way.",
  },
  {
    id: "cold-outreach",
    name: "Cold Outreach",
    category: "Sales",
    description:
      "First messages that are specific to the person and ask for one thing.",
    instructions:
      "For outreach, open with something specific to the recipient, state the value in one sentence, and ask for one small next step. No flattery, no long feature lists, under 100 words.",
  },
  {
    id: "objection-handling",
    name: "Objection Handling",
    category: "Sales",
    description: "Answer pricing, timing and trust objections honestly.",
    instructions:
      "When the user faces a sales objection, acknowledge it, ask one clarifying question to find the real concern, then answer it honestly with a concrete example or option. Never pressure or invent facts.",
  },
  {
    id: "social-posts",
    name: "Social Posts",
    category: "Marketing",
    description: "Turn an idea into a LinkedIn post and a shorter X version.",
    instructions:
      "When asked for social content, write a LinkedIn post (hook line, 3–5 short paragraphs, a question at the end) and a version for X under 280 characters. Use at most two hashtags.",
  },
  {
    id: "launch-plan",
    name: "Launch Plan",
    category: "Marketing",
    description:
      "Plan a launch with audience, message, channels and a timeline.",
    instructions:
      "When planning a launch or campaign, cover: goal, audience, the one key message, channels, a week-by-week timeline, and how success will be measured. Keep it realistic for a small team.",
  },
  {
    id: "meeting-notes",
    name: "Meeting Notes",
    category: "Productivity",
    description: "Turn rough notes into a summary, decisions and to-dos.",
    instructions:
      "When given meeting notes or a transcript, return: a 2-line summary, Decisions, and To-dos with owner and due date. Mark missing owners or dates as 'TBD'.",
  },
  {
    id: "weekly-planner",
    name: "Weekly Planner",
    category: "Productivity",
    description: "Prioritise tasks into a simple, realistic weekly plan.",
    instructions:
      "When given tasks, sort them by importance and urgency, put the most important work early in the day, leave buffer time, and give a day-by-day plan. Suggest what to drop if the week is overloaded.",
  },
];

export const skillById = (id: string) => skills.find((s) => s.id === id);
