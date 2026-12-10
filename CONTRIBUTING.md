# Contributing to Kaamivo

Thanks for helping. A few things make reviews quick.

## Set up

```bash
npm install
npm run dev
```

The website lives in `apps/website` and the Cloudflare Worker in `cloudflare/broker`. Each has its own `package.json`; run `npm install` inside that folder to work on it.

## Before you open a pull request

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
```

- Keep a pull request to one change.
- Add or update a test for what you changed.
- For anything you can see in the app, add a screenshot.
- Write UI text in plain words: say what happens, not how it works.

## Reporting bugs

Open an issue with the **Bug report** form. Remove any API keys, emails or personal details from logs and screenshots first.
