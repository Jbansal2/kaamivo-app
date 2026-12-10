// Titles and descriptions for the resource pages linked from the main menu.
export const infoPageMeta = {
  "/news/": {
    title: "News | Kaamivo",
    description:
      "Announcements from the Kaamivo team, starting with Kaamivo for Windows: a desktop app for your team of AI agents.",
  },
  "/guides/": {
    title: "Guides | Kaamivo",
    description:
      "Get started with Kaamivo: install the Windows app, meet your six agents, set approvals and choose a model for each agent.",
  },
  "/compare/": {
    title: "Compare | Kaamivo",
    description:
      "How a team of Kaamivo agents compares with a single chat assistant and with doing research, follow-ups and content by hand.",
  },
  "/plugins/": {
    title: "Plugins and connected apps | Kaamivo",
    description:
      "Connect Gmail, Google Calendar, Slack, Notion, Linear and GitHub once, and every Kaamivo agent can use them.",
  },
  "/changelog/": {
    title: "Changelog | Kaamivo",
    description:
      "What is new in Kaamivo, release by release, starting with the Windows desktop app.",
  },
} as const;

export type InfoPath = keyof typeof infoPageMeta;
export const infoPaths = Object.keys(infoPageMeta) as InfoPath[];
