# Notes for AI coding agents

Read this before changing code in this repo.

## Layout

- The desktop app is at the repo root: `src/main` (Electron main), `src/preload`, `src/renderer` (React), `src/shared`.
- `apps/website` is the website (Vite + React). It has its own `package.json`.
- `cloudflare/broker` is a Cloudflare Worker with its own `package.json`.

## Checks

Run all of these before you finish:

```bash
npx prettier --write src
npm run typecheck
npm run lint
npm test
```

## Rules

- UI text is plain and short. Say what happens; don't explain the internals.
- Agents must ask the user before any step that changes something outside their own folder. Don't add a path around approvals.
- Never commit `.env`, keys or personal data. Build-time settings go in `.env` (see `.env.example`).
- Keep `src/shared` free of Electron and Node-only imports; both sides use it.
