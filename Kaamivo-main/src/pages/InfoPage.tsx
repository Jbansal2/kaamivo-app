import { useRef, type ReactNode } from "react";
import BriefDialog from "../landing/BriefDialog";
import AgentIcon from "../landing/AgentIcon";
import SiteHeader from "../shared/SiteHeader";
import SiteFooter from "../shared/SiteFooter";
import { agentCatalog } from "../shared/agentCatalog";
import { downloadProps, WindowsLogo } from "../shared/download";
import type { InfoPath } from "./pageMeta";
import "./info-page.css";

type Section = { id: string; title: string; body: ReactNode };
type Page = {
  kicker: string;
  heading: string;
  intro: string;
  sections: Section[];
};

const DownloadCta = () => (
  <a className="ip-download" {...downloadProps}>
    <WindowsLogo /> Download for Windows
  </a>
);

type AgentDetails = {
  line: string;
  does: string[];
  apps: string;
  ask: string;
  asks: string;
};

const agentDetails: [keyof typeof agentCatalog, AgentDetails][] = [
  [
    "research",
    {
      line: "Researches prospects and prepares a brief on each one.",
      does: [
        "Finds companies and people that fit who you sell to",
        "Reads their site, news and recent launches",
        "Writes a one-page brief with a suggested opener",
      ],
      apps: "Web search, Google Sheets, Notion",
      ask: "Find 5 design studios hiring this month and brief me on the best one.",
      asks: "Adding anyone to your pipeline or sheet.",
    },
  ],
  [
    "sales",
    {
      line: "Follows up on deals and turns interest into a next step.",
      does: [
        "Spots deals that have gone quiet",
        "Drafts follow-ups with the right file attached",
        "Keeps your pipeline and next steps up to date",
      ],
      apps: "Gmail, HubSpot, Google Sheets",
      ask: "Which deals haven't heard from us in a week? Draft the follow-ups.",
      asks: "Sending any email or changing a deal.",
    },
  ],
  [
    "marketing",
    {
      line: "Plans campaigns and launches.",
      does: [
        "Turns a launch date into a day-by-day plan",
        "Drafts posts, emails and the landing page copy",
        "Puts the plan on your calendar",
      ],
      apps: "Google Calendar, LinkedIn, Notion",
      ask: "We launch in two weeks. Plan the campaign and put it on my calendar.",
      asks: "Scheduling or publishing anything.",
    },
  ],
  [
    "email",
    {
      line: "Drafts email, including thoughtful follow-ups.",
      does: [
        "Writes replies and follow-ups in your tone",
        "Sums up long threads in a few lines",
        "Reminds you about emails still waiting on an answer",
      ],
      apps: "Gmail, Outlook, Google Calendar",
      ask: "Write a short recap to Alex after yesterday's demo, with one next step.",
      asks: "Sending any email.",
    },
  ],
  [
    "text",
    {
      line: "Writes content for posts, pages and messages.",
      does: [
        "Writes LinkedIn posts, blog posts and page copy",
        "Rewrites text to be shorter, clearer or friendlier",
        "Turns notes and updates into a post people read",
      ],
      apps: "LinkedIn, Google Docs, Notion",
      ask: "Turn this week's two new features into a LinkedIn post.",
      asks: "Publishing anything.",
    },
  ],
  [
    "voice",
    {
      line: "Handles calls.",
      does: [
        "Calls to confirm, reschedule or follow up",
        "Books the time it agrees on your calendar",
        "Leaves you a short note on every call",
      ],
      apps: "Phone, Google Calendar",
      ask: "Alex missed the demo. Call and offer Thursday or Friday afternoon.",
      asks: "Making any call.",
    },
  ],
];

const apps = {
  "email-calendar": {
    title: "Email and calendar",
    items: [
      [
        "Gmail",
        "#e4473b",
        "Milo drafts replies and follow-ups; Leo keeps deal threads moving.",
      ],
      [
        "Google Calendar",
        "#1a73e8",
        "Agents see when you are free and suggest times for calls.",
      ],
    ],
  },
  "team-chat": {
    title: "Team chat",
    items: [
      [
        "Slack",
        "#611f69",
        "Agents share updates and hand work over where your team already talks.",
      ],
    ],
  },
  "docs-projects": {
    title: "Docs, projects and code",
    items: [
      [
        "Notion",
        "#111111",
        "Lexi and Nova work from your briefs, notes and plans.",
      ],
      [
        "Linear",
        "#5e6ad2",
        "Agents keep track of the tasks and projects they are working on.",
      ],
      ["GitHub", "#24292f", "Agents can read and reference your repositories."],
    ],
  },
} as const;

const pages: Record<InfoPath, Page> = {
  "/news/": {
    kicker: "News",
    heading: "What's new at Kaamivo",
    intro: "Announcements from the Kaamivo team.",
    sections: [
      {
        id: "windows",
        title: "Kaamivo for Windows is coming soon",
        body: (
          <>
            <p className="ip-date">25 October 2026</p>
            <p>
              Kaamivo for Windows is coming soon. Once it is out, install it,
              connect one app, pick your first agent and give it a small task.
            </p>
            <p>
              Your team of six agents comes with it: Atlas for research, Leo for
              sales, Nova for marketing, Milo for email, Lexi for content and
              Aria for calls. They ask before they send anything on your behalf.
            </p>
            <DownloadCta />
          </>
        ),
      },
    ],
  },
  "/guides/": {
    kicker: "Guides",
    heading: "Get the most out of your agents",
    intro:
      "Short guides to setting up Kaamivo and working with your team of agents.",
    sections: [
      {
        id: "getting-started",
        title: "Getting started",
        body: (
          <>
            <ol className="ip-steps">
              <li>
                <b>Download and install.</b> Get Kaamivo for Windows and run the
                installer.
              </li>
              <li>
                <b>Connect one app.</b> Start with the app you use most, such as
                Gmail or Slack. Every agent can use it once it is connected.
              </li>
              <li>
                <b>Pick your first agent.</b> Choose the job you want help with
                first: research, sales, marketing, email, content or calls.
              </li>
              <li>
                <b>Give it a small task.</b> Watch how it works, then hand over
                more.
              </li>
            </ol>
            <DownloadCta />
          </>
        ),
      },
      {
        id: "agents",
        title: "Meet your agents",
        body: (
          <>
            <p>
              Each agent is an AI teammate with its own job. Give it a task in
              plain words; it does the work and asks you before anything leaves
              your workspace. You can rename them, change what they do, or make
              your own.
            </p>
            <ul className="ip-agents ip-agents-full">
              {agentDetails.map(([key, d]) => {
                const agent = agentCatalog[key];
                return (
                  <li key={key}>
                    <span className="ip-agent-icon">
                      <AgentIcon color={agent.color} />
                    </span>
                    <span className="ip-agent-body">
                      <b>
                        {agent.name} <small>{agent.role}</small>
                      </b>
                      {d.line}
                      <ul className="ip-agent-does">
                        {d.does.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                      <span className="ip-agent-meta">
                        <span>
                          <em>Works with</em> {d.apps}
                        </span>
                        <span>
                          <em>Asks you before</em> {d.asks}
                        </span>
                      </span>
                      <q className="ip-agent-ask">{d.ask}</q>
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        ),
      },
      {
        id: "approvals",
        title: "Approvals and safety",
        body: (
          <>
            <p>
              Agents prepare the work and ask before they send an email, post or
              message on your behalf. You stay in control of anything that
              leaves your workspace.
            </p>
            <p>
              Drafts, call notes and connected-app keys stay in your workspace
              and are only used to do the work you ask for.
            </p>
          </>
        ),
      },
      {
        id: "models",
        title: "Choosing a model",
        body: (
          <p>
            You can pick a model per agent, such as Claude, GPT, Gemini or Grok,
            and switch it mid-conversation. The agent keeps its job and its
            memory when you switch.
          </p>
        ),
      },
    ],
  },
  "/compare/": {
    kicker: "Compare",
    heading: "How Kaamivo compares",
    intro:
      "Where a team of agents fits next to the tools and habits you already have.",
    sections: [
      {
        id: "chat-assistant",
        title: "Kaamivo vs a chat assistant",
        body: (
          <table className="ip-table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="ip-sr">Topic</span>
                </th>
                <th scope="col">Kaamivo</th>
                <th scope="col">A single chat window</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Who does the work</th>
                <td>Six agents, each with its own job</td>
                <td>One assistant you prompt each time</td>
              </tr>
              <tr>
                <th scope="row">Handing work on</th>
                <td>Agents pass leads, drafts and notes to each other</td>
                <td>You copy results between conversations</td>
              </tr>
              <tr>
                <th scope="row">Your apps</th>
                <td>Connect an app once and every agent can use it</td>
                <td>Usually pasted in by hand</td>
              </tr>
              <tr>
                <th scope="row">Sending things</th>
                <td>Agents ask before anything leaves your workspace</td>
                <td>You send everything yourself</td>
              </tr>
              <tr>
                <th scope="row">Models</th>
                <td>Pick a model per agent and switch any time</td>
                <td>Whatever the chat uses</td>
              </tr>
            </tbody>
          </table>
        ),
      },
      {
        id: "by-hand",
        title: "Kaamivo vs doing it by hand",
        body: (
          <table className="ip-table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="ip-sr">Topic</span>
                </th>
                <th scope="col">With Kaamivo</th>
                <th scope="col">By hand</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Research</th>
                <td>Atlas prepares a brief on each prospect</td>
                <td>You search and take notes yourself</td>
              </tr>
              <tr>
                <th scope="row">Follow-ups</th>
                <td>Leo and Milo draft the next step for your yes</td>
                <td>You track and write every reply</td>
              </tr>
              <tr>
                <th scope="row">Content</th>
                <td>Nova and Lexi plan and draft, you review</td>
                <td>You start from a blank page</td>
              </tr>
              <tr>
                <th scope="row">Control</th>
                <td>You approve anything that gets sent</td>
                <td>You do every step</td>
              </tr>
            </tbody>
          </table>
        ),
      },
    ],
  },
  "/plugins/": {
    kicker: "Plugins",
    heading: "Connect the apps you already use",
    intro:
      "Connect an app once and every agent can use it. More apps are on the way.",
    sections: Object.entries(apps).map(([id, group]) => ({
      id,
      title: group.title,
      body: (
        <ul className="ip-apps">
          {group.items.map(([name, color, line]) => (
            <li key={name}>
              <span
                className="ip-app-mark"
                style={{ background: color }}
                aria-hidden="true"
              >
                {name[0]}
              </span>
              <span>
                <b>{name}</b>
                {line}
              </span>
            </li>
          ))}
        </ul>
      ),
    })),
  },
  "/changelog/": {
    kicker: "Changelog",
    heading: "What's changed",
    intro: "New features and fixes in Kaamivo, newest first.",
    sections: [
      {
        id: "2026-10-25",
        title: "25 October 2026",
        body: (
          <>
            <span className="ip-tag">New</span>
            <ul className="ip-list">
              <li>Kaamivo for Windows is coming soon.</li>
              <li>
                Six agents ready to work: Atlas (research), Leo (sales), Nova
                (marketing), Milo (email), Lexi (content) and Aria (calls).
              </li>
              <li>
                Agents ask before they send an email, post or message on your
                behalf.
              </li>
              <li>
                Pick a model per agent, such as Claude, GPT, Gemini or Grok, and
                switch it mid-conversation.
              </li>
              <li>
                Connect Gmail, Google Calendar, Slack, Notion, Linear or GitHub
                once and every agent can use it.
              </li>
            </ul>
            <p>
              Bigger announcements also appear on the <a href="/news/">News</a>{" "}
              page.
            </p>
          </>
        ),
      },
    ],
  },
};

export default function InfoPage({ path }: { path: InfoPath }) {
  const page = pages[path];
  const dialogRef = useRef<HTMLDialogElement>(null);
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader currentPath={path} />
      <main id="main" className="ip">
        <header className="ip-hero">
          <span className="ip-kicker">{page.kicker}</span>
          <h1>{page.heading}</h1>
          <p>{page.intro}</p>
          {page.sections.length > 1 && (
            <nav className="ip-toc" aria-label="On this page">
              {page.sections.map((s) => (
                <a key={s.id} href={`#${s.id}`}>
                  {s.title}
                </a>
              ))}
            </nav>
          )}
        </header>
        {page.sections.map((s) => (
          <section
            key={s.id}
            id={s.id}
            className="ip-section"
            aria-labelledby={`${s.id}-title`}
          >
            <h2 id={`${s.id}-title`}>{s.title}</h2>
            <div className="ip-body">{s.body}</div>
          </section>
        ))}
      </main>
      <SiteFooter onContact={() => dialogRef.current?.showModal()} />
      <BriefDialog ref={dialogRef} />
    </>
  );
}
