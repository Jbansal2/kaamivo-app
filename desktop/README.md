# Kaamivo for Windows

The desktop app for Kaamivo: six AI agents (Atlas, Leo, Nova, Milo, Lexi and Aria) that you chat with, that hand work to each other, and that wait for your approval before every handoff.

It runs on **your own API key** for Claude (Anthropic), OpenAI or Gemini. You can pick a different model for each agent.

## Run it

You need Node.js 22 or newer.

```bash
cd desktop
npm install
npm run dev
```

`npm install` also downloads Electron (about 100 MB), so it takes a minute. If `npm run dev` says "Electron uninstall", run `node node_modules/electron/install.js` once.

## Build the installer

```bash
npm run dist
```

This writes `release/Kaamivo-Setup.exe`. Build it on Windows.

To make the website's **Download for Windows** button work, upload that file so it is served at `/downloads/Kaamivo-Setup.exe`. One way is to copy it to the website's `public/downloads/` folder. If you host it somewhere else, such as GitHub Releases, set `VITE_WINDOWS_DOWNLOAD_URL` to its URL when you build the website.

The installer isn't code-signed yet, so Windows SmartScreen will warn people the first time. A code-signing certificate removes that warning.

## Checks

```bash
npm test           # unit + UI tests
npm run typecheck
npm run lint
```

## How it works

| Folder         | What it does                                                                                                   |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| `src/main`     | Electron main process. Talks to the AI providers (streaming), saves chats and settings, and encrypts API keys. |
| `src/preload`  | The narrow bridge (`window.kaamivo`) between the window and the main process.                                  |
| `src/renderer` | The React UI: sidebar, chat, handoff cards, settings and first-run screen.                                     |
| `src/shared`   | Agents and their prompts, models, types, the SSE parser and handoff parsing.                                   |

- **Handoffs:** when an agent thinks a teammate should take over, it ends its reply with `HANDOFF -> leo: what to do`. The app turns that line into an Approve/Decline card. Approving sends the teammate a brief along with the previous reply.
- **Keys:** API keys are encrypted with Windows (DPAPI, via Electron `safeStorage`). They are stored in `%APPDATA%\Kaamivo\keys.json` and only the main process reads them. The window never sees a key.
- **Data:** settings and chats are stored in `%APPDATA%\Kaamivo\` (`settings.json`, `conversations.json`). Each agent keeps its last 500 messages.
- **Security:** the window runs sandboxed with context isolation and a strict Content-Security-Policy. It can't navigate away or open new windows, and links in replies open in your browser.
