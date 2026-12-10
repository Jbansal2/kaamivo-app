# How Kaamivo works

## Processes

| Part         | Folder         | What it does                                                                                      |
| ------------ | -------------- | ------------------------------------------------------------------------------------------------- |
| Main process | `src/main`     | Talks to AI providers (streaming), runs chats and group chats, approvals, routines, apps, storage |
| Preload      | `src/preload`  | Exposes `window.kaamivo`, the only way the window reaches the main process                        |
| Renderer     | `src/renderer` | The React UI: sidebar, chats, profiles, settings                                                  |
| Shared       | `src/shared`   | Types, models, agent prompts, the SSE parser and handoff parsing                                  |

## AI providers

- **Accounts, no key:** Claude Code (`claudecode`), Codex for a ChatGPT plan (`codex`) and the Gemini CLI for a Google account (`geminicli`). Kaamivo runs the person's own signed-in app and reads its JSON output. See `src/main/claudeCode.ts` and `src/main/accounts.ts`.
- **On this PC:** Ollama and LM Studio. Kaamivo finds their models live; no key is needed.
- **API keys:** OpenAI-style, Anthropic and Gemini APIs, streamed in `src/main/providers.ts`.

## Approvals

When an agent wants to do something that changes the world (send an email, write a file outside its folder, use the computer), the main process shows an approval card and waits. "Always allow" rules are per agent. See `src/main/approvals.ts`.

## Data

Everything is stored in `%APPDATA%\Kaamivo\`: agents, chats, group chats, routines, usage and memory. Keys are encrypted with Windows (Electron `safeStorage`).
