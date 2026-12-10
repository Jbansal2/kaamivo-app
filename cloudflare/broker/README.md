# Kaamivo connected-apps broker

A tiny Cloudflare Worker that lets every Kaamivo user press **Connect** on
Google Calendar, Gmail, Slack, Notion and 250+ other apps **without adding any
key**, the way MausBot does it.

- It keeps **Kaamivo's Composio project key** as a Cloudflare secret. The
  desktop app never contains it.
- Each Kaamivo install registers once (`POST /v1/installations`) and gets its
  own secret token. The broker stores only a hash of it.
- With that token an install can connect apps, list its own connections,
  disconnect them and run app tools, always as its **own** Composio user
  (`kaamivo-<install id>`). It can never reach another install's connections.
- New registrations are limited per IP address (20 an hour by default).

## Deploy (one time, about 10 minutes)

You need a free Cloudflare account and a Composio project key
(<https://platform.composio.dev> → Settings → API Keys).

```powershell
cd broker
npm install
npx wrangler login
npx wrangler kv namespace create KAAMIVO_BROKER
```

Paste the `id` it prints into `wrangler.toml` (replace
`PASTE_KV_NAMESPACE_ID_HERE`). Then:

```powershell
npx wrangler secret put COMPOSIO_API_KEY
npx wrangler deploy
```

`deploy` prints the address, e.g. `https://kaamivo-broker.<you>.workers.dev`.

## Point Kaamivo at it

In the app's `.env` (repo root):

```
MAIN_VITE_KAAMIVO_BROKER_URL=https://kaamivo-broker.<you>.workers.dev
```

Restart `npm run dev` (or rebuild the installer). Now **Settings → AI → Other
services → Composio** shows *Ready · Kaamivo's connection service*, and Connect
works on every app for every user.

A Composio key saved in Settings on one PC still wins over the broker there.

## Routes

| Method | Path | What it does |
| --- | --- | --- |
| POST | `/v1/installations` | Register an install → `{ installationId, token }` |
| GET | `/v1/installations/self` | Check the token → `{ installationId }` |
| POST | `/v1/connect` | `{ app: "googlecalendar" }` → `{ redirectUrl, accountId }` |
| GET | `/v1/accounts` | This install's connections |
| GET | `/v1/accounts/:id` | One connection's status (`ACTIVE`, `INITIATED`, …) |
| DELETE | `/v1/accounts/:id` | Disconnect |
| POST | `/v1/tools/execute/:TOOL` | `{ arguments }` → runs a Composio tool as this install |

All but the first need `Authorization: Bearer <token>`.

## Develop

```powershell
npm test          # broker tests with a fake Composio and KV
npm run typecheck
npx wrangler dev  # local Worker; put COMPOSIO_API_KEY in .dev.vars
```

## Costs and limits

Cloudflare Workers and KV free tiers cover a small user base. Composio bills
your project for tool runs and connections; check its pricing before a big
launch.
