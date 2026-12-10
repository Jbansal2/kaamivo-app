// The main menu. Every link points at a prerendered page listed in
// src/seo/pages.ts, optionally with a #section on that page.

export type NavLink = { label: string; href: string; description?: string };
export type NavMenu = NavLink & { items?: NavLink[] };

export const navMenus: NavMenu[] = [
  {
    label: "News",
    href: "/news/",
    items: [
      {
        label: "All news",
        href: "/news/",
        description: "Announcements from the Kaamivo team",
      },
      {
        label: "Kaamivo for Windows",
        href: "/news/#windows",
        description: "The desktop app is coming soon",
      },
    ],
  },
  {
    label: "Guides",
    href: "/guides/",
    items: [
      {
        label: "Getting started",
        href: "/guides/#getting-started",
        description: "Install, connect an app, give your first task",
      },
      {
        label: "Meet your agents",
        href: "/guides/#agents",
        description: "What each of the six agents does",
      },
      {
        label: "Approvals and safety",
        href: "/guides/#approvals",
        description: "Agents ask before anything leaves your workspace",
      },
      {
        label: "Choosing a model",
        href: "/guides/#models",
        description: "Pick a brain per agent and switch any time",
      },
    ],
  },
  {
    label: "Compare",
    href: "/compare/",
    items: [
      {
        label: "Kaamivo vs a chat assistant",
        href: "/compare/#chat-assistant",
        description: "A team with jobs, not one chat window",
      },
      {
        label: "Kaamivo vs doing it by hand",
        href: "/compare/#by-hand",
        description: "Where agents save you the busywork",
      },
    ],
  },
  {
    label: "Plugins",
    href: "/plugins/",
    items: [
      {
        label: "All connected apps",
        href: "/plugins/",
        description: "Connect an app once, every agent can use it",
      },
      {
        label: "Email and calendar",
        href: "/plugins/#email-calendar",
        description: "Gmail and Google Calendar",
      },
      {
        label: "Team chat",
        href: "/plugins/#team-chat",
        description: "Slack",
      },
      {
        label: "Docs, projects and code",
        href: "/plugins/#docs-projects",
        description: "Notion, Linear and GitHub",
      },
    ],
  },
  { label: "Docs", href: "/docs/" },
  { label: "Changelog", href: "/changelog/" },
];
