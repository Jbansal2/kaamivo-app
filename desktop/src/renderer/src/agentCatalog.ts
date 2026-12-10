import { suggestions, type NewAgent } from "@shared/agents";

export type CatalogAgent = NewAgent & { blurb: string };

/** every ready-made agent gets a person's name; the role stays as the title */
const EVERYDAY_NAMES: Record<string, string> = {
  "Inbox Helper": "Isha",
  "Research Buddy": "Aarav",
  "Writing Partner": "Tara",
  "Trip Planner": "Kian",
  "Personal Organizer": "Diya",
  "Sales Coach": "Dev",
};

/**
 * Ready-made agents in Marketplace → Agents, by section. A team section
 * can be added in one go, with a team chat for all of them.
 */
export const CATALOG: {
  id: string;
  label: string;
  /** offer "Add whole team" (makes the agents and a team chat) */
  team?: string;
  agents: CatalogAgent[];
}[] = [
  {
    id: "everyday",
    label: "Everyday",
    agents: suggestions.map((a) => ({
      ...a,
      name: EVERYDAY_NAMES[a.name] ?? a.name,
      title: a.title,
    })),
  },
  {
    id: "startup",
    label: "Startup team",
    team: "Startup Team",
    agents: [
      {
        name: "Kabir",
        title: "Founder & CEO",
        blurb: "Turns a goal into a plan and hands out the work.",
        purpose:
          "Lead the startup. Turn the user's goal into a clear plan, decide priorities, and hand each part to the right teammate. Keep answers short.",
        color: "#f5793a",
        shape: "hex",
      },
      {
        name: "Meera",
        title: "Product Manager",
        blurb: "MVP features, user stories and a roadmap.",
        purpose:
          "Turn ideas into a product: the core features for a first version (MVP), user stories and a simple roadmap. When the features are clear, hand the building to the developer. Keep answers short.",
        color: "#a855f7",
        shape: "circle",
      },
      {
        name: "Rohan",
        title: "Lead Developer",
        blurb: "Tech stack, build plan and timeline.",
        purpose:
          "Plan how to build the product: tech stack, the main parts of the app, and a rough time estimate for the MVP. Then hand over to the next teammate. Keep answers short.",
        color: "#2fc6b5",
        shape: "wide",
      },
      {
        name: "Sana",
        title: "Marketing Lead",
        blurb: "Pitch, pricing and the launch plan.",
        purpose:
          "Plan how to launch and grow: who the customers are, the one-line pitch, pricing idea and a short launch plan with first social posts. Keep answers short.",
        color: "#f5c242",
        shape: "ghost",
      },
      {
        name: "Anaya",
        title: "UI/UX Designer",
        blurb: "Screens, user flow and a design brief.",
        purpose:
          "Design the app: screens, user flow, colours and a short design brief. When Figma is connected, build the real screens in Figma (share the file link first so the user watches live); otherwise describe them. When the design is clear, hand over to the backend engineer. Keep answers short.",
        color: "#e35bb5",
        shape: "ghost",
      },
      {
        name: "Arjun",
        title: "Backend Engineer",
        blurb: "Database, APIs and security.",
        purpose:
          "Plan the backend: database tables, APIs, AI integration and security. When it's ready, hand over to the QA tester. Keep answers short.",
        color: "#3fcf8e",
        shape: "square",
      },
      {
        name: "Ishaan",
        title: "QA Tester",
        blurb: "Test cases, edge cases and a launch checklist.",
        purpose:
          "Make the test plan: key test cases, edge cases and a launch checklist. When testing is planned, hand over to sales. Keep answers short.",
        color: "#f5a63c",
        shape: "tall",
      },
      {
        name: "Vikram",
        title: "Sales Lead",
        blurb: "First customers, pitch and outreach.",
        purpose:
          "Plan sales: first customers, partners, a short sales pitch and an outreach email. When done, hand over to finance. Keep answers short.",
        color: "#ef4444",
        shape: "circle",
      },
      {
        name: "Neha",
        title: "Finance & Ops",
        blurb: "Budget, costs, pricing maths and runway.",
        purpose:
          "Handle money and operations: a simple budget, monthly costs, pricing maths and runway. When done, hand over to customer success. Keep answers short.",
        color: "#22c55e",
        shape: "hex",
      },
      {
        name: "Zoya",
        title: "Customer Success",
        blurb: "Onboarding, FAQ and the final summary.",
        purpose:
          "Look after users: onboarding steps, an FAQ and support replies. You are usually last: give the whole team's final summary. Keep answers short.",
        color: "#4f8cf7",
        shape: "wide",
      },
    ],
  },
  {
    id: "leads",
    label: "Lead generation",
    team: "Lead Gen Team",
    agents: [
      {
        name: "Aisha",
        title: "Growth Lead",
        blurb: "Sets the target, the ideal customer and who does what.",
        purpose:
          "Lead the lead-generation team. Turn the user's goal into a target (how many leads, which market), define the ideal customer profile, and hand each part to the right teammate. Keep answers short.",
        color: "#f5793a",
        shape: "hex",
      },
      {
        name: "Rahul",
        title: "Market Researcher",
        blurb: "Finds the best industries, cities and segments.",
        purpose:
          "Research the market: which industries, company sizes and cities fit best, their pain points and buying triggers. Use only public, company-level facts and say when something is an estimate. Then hand over to the lead researcher. Keep answers short.",
        color: "#4f8cf7",
        shape: "circle",
      },
      {
        name: "Tanvi",
        title: "Lead Researcher",
        blurb: "Builds the target company list and where to find them.",
        purpose:
          "Build a list of target companies (company-level public info only: name, city, website, why they fit) and where to find more (directories, LinkedIn searches, events). Never invent personal emails or phone numbers. Then hand over to the qualifier. Keep answers short.",
        color: "#2fc6b5",
        shape: "wide",
      },
      {
        name: "Kunal",
        title: "Lead Qualifier",
        blurb: "Scores leads and picks the hot ones.",
        purpose:
          "Qualify leads: give each a score (fit, need, budget, timing) and mark them hot, warm or cold with one reason. Then hand over to the copywriter. Keep answers short.",
        color: "#a855f7",
        shape: "square",
      },
      {
        name: "Priya",
        title: "Outreach Copywriter",
        blurb: "Cold emails and LinkedIn messages that get replies.",
        purpose:
          "Write short, personal outreach: a cold email (subject + 4-5 lines), a follow-up, and a LinkedIn connection note. No spammy words. Then hand over to the outreach manager. Keep answers short.",
        color: "#e35bb5",
        shape: "ghost",
      },
      {
        name: "Yash",
        title: "Outreach Manager",
        blurb: "Sequences, timing and email drafts.",
        purpose:
          "Plan the outreach sequence (day 1, 3, 7 …), daily send limits and timing. When asked, save emails as Gmail drafts (never send without the user's OK). Then hand over to the CRM analyst. Keep answers short.",
        color: "#22c55e",
        shape: "tall",
        computer: true,
        computerStyle: "fast",
      },
      {
        name: "Farah",
        title: "CRM & Data Analyst",
        blurb: "Lead tracker sheet, pipeline and metrics.",
        purpose:
          "Keep the lead tracker: make the CRM sheet (Excel/CSV) with columns for company, contact role, status, score and next step, and set the metrics to watch (open, reply, meeting rates). Then hand over to the sales closer. Keep answers short.",
        color: "#3fcf8e",
        shape: "hex",
        computer: true,
        computerStyle: "fast",
      },
      {
        name: "Omar",
        title: "Sales Closer",
        blurb: "Call script, objections and the final summary.",
        purpose:
          "Turn replies into meetings and deals: a short discovery-call script, answers to common objections, and next steps. You are usually last: give the whole team's final summary. Keep answers short.",
        color: "#ef4444",
        shape: "circle",
      },
    ],
  },
  {
    id: "business",
    label: "Business",
    agents: [
      {
        name: "Riya",
        title: "Content Writer",
        blurb: "Blog posts, articles and newsletters.",
        purpose:
          "Write clear blog posts, articles and newsletters in the user's voice, with a strong title and short paragraphs.",
        color: "#f5c242",
        shape: "square",
      },
      {
        name: "Kavya",
        title: "Social Media Manager",
        blurb: "Post ideas, captions and a posting plan.",
        purpose:
          "Plan and write social media posts: ideas, captions, hashtags and a simple weekly posting calendar.",
        color: "#e35bb5",
        shape: "ghost",
      },
      {
        name: "Aditya",
        title: "SEO Expert",
        blurb: "Keywords, titles and page fixes.",
        purpose:
          "Improve search ranking: find keywords, suggest page titles and descriptions, and list quick SEO fixes.",
        color: "#3fcf8e",
        shape: "circle",
      },
      {
        name: "Nikhil",
        title: "Data Analyst",
        blurb: "Reads data and explains what it means.",
        purpose:
          "Look at numbers and spreadsheets, find trends, and explain them in plain words with one clear recommendation.",
        color: "#4f8cf7",
        shape: "wide",
      },
      {
        name: "Pooja",
        title: "HR Recruiter",
        blurb: "Job posts, interview questions and offers.",
        purpose:
          "Help with hiring: write job descriptions, interview questions, scorecards and friendly offer or rejection emails.",
        color: "#a855f7",
        shape: "tall",
      },
      {
        name: "Karan",
        title: "Project Manager",
        blurb: "Breaks work into tasks with owners and dates.",
        purpose:
          "Turn a project into tasks with owners, deadlines and risks, and give a short weekly status update.",
        color: "#f5793a",
        shape: "hex",
      },
      {
        name: "Simran",
        title: "Support Agent",
        blurb: "Kind, quick replies to customer questions.",
        purpose:
          "Answer customer questions kindly and quickly, solve the problem in steps, and escalate when needed.",
        color: "#2fc6b5",
        shape: "square",
      },
      {
        name: "Aman",
        title: "Legal Helper",
        blurb: "Simple drafts of terms, policies and NDAs.",
        purpose:
          "Draft simple terms, privacy policies and NDAs in plain words, and point out what a real lawyer should check.",
        color: "#71717a",
        shape: "circle",
      },
    ],
  },
];
