<div align="center">

# Kaamivo

**Your own team of AI agents, in a chat app on your computer.**

Every agent in the sidebar is a real AI teammate with its own job, its own model and its own memory.
Talk to them like contacts. Put them in group chats. Approve what matters.

![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Electron](https://img.shields.io/badge/Electron-Windows-2B2E3A?logo=electron&logoColor=9FEAF9)
![Agents](https://img.shields.io/badge/AI-Claude%20·%20ChatGPT%20·%20Gemini%20·%20Ollama-d97757)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue)](LICENSE)
[![CI](https://github.com/Jbansal2/kaamivo-app/actions/workflows/ci.yml/badge.svg)](https://github.com/Jbansal2/kaamivo-app/actions/workflows/ci.yml)

<br>

<a href="https://github.com/Jbansal2/kaamivo-app/releases/latest/download/Kaamivo-Setup.exe">
  <img src="https://img.shields.io/badge/%E2%AC%87%EF%B8%8F%20%20Download%20for%20Windows-070707?style=for-the-badge&labelColor=070707&color=4cc2ff" alt="Download Kaamivo for Windows (.exe)" height="40">
</a>

<sub>Windows 10 and 11, x64 · [all releases](https://github.com/Jbansal2/kaamivo-app/releases)</sub>

</div>

## What it does

- **A team, not a chatbot.** Make agents for research, sales, email, content or anything else. Each has a name, a face, a job and its own settings.
- **Uses the AI you already have.** Sign in with your Claude account or ChatGPT plan, use Gemini with your Google account, run models on your PC with Ollama or LM Studio, or paste an API key (OpenAI, Gemini, Grok, Mistral, DeepSeek, OpenRouter and more).
- **Group chats.** Put agents in a room, mention one with `@`, and let them hand work to each other.
- **Your apps.** Connect Gmail, Google Calendar, Slack, Notion and more, or add your own MCP servers.
- **You stay in charge.** Agents ask before each step that changes something. Choose "Ask first" or "Full access" per agent, and see every action in the Inbox.
- **Routines and memory.** Schedule work ("every weekday at 9"), teach an agent a task once, and let it remember what matters.
- **Runs on your computer.** Chats, keys and files stay on your PC. Keys are encrypted with Windows.

## Run it from source

You need Node.js 22 or newer, on Windows.

```bash
npm install
npm run dev
```

`npm install` also downloads Electron (about 100 MB). For Google sign-in and connected apps, copy `.env.example` to `.env` first; see [docs/google-setup.md](docs/google-setup.md).

| Command             | What it does                      |
| ------------------- | --------------------------------- |
| `npm run dev`       | Start the app with live reload    |
| `npm test`          | Unit and UI tests                 |
| `npm run typecheck` | TypeScript                        |
| `npm run lint`      | ESLint                            |
| `npm run dist`      | Build `release/Kaamivo-Setup.exe` |

## What's in this repo

| Folder                                   | What it is                                                                   |
| ---------------------------------------- | ---------------------------------------------------------------------------- |
| [`src/main`](src/main)                   | Electron main process: AI providers, chats, agents, approvals, apps, storage |
| [`src/preload`](src/preload)             | The narrow `window.kaamivo` bridge between the window and the main process   |
| [`src/renderer`](src/renderer)           | The React UI                                                                 |
| [`src/shared`](src/shared)               | Types, models, agent prompts and helpers used on both sides                  |
| [`apps/website`](apps/website)           | The kaamivo website: guides, docs and pages                                  |
| [`cloudflare/broker`](cloudflare/broker) | The Cloudflare Worker that lets people connect apps without their own key    |
| [`docs`](docs)                           | How things work, and how to set them up                                      |

More detail in [docs/architecture.md](docs/architecture.md).

## Contributing

Pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. Found a security problem? See [SECURITY.md](SECURITY.md).

## License

Kaamivo is licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE).
