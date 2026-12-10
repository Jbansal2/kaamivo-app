# Contributing

Use Node.js 20.19+ (20.x), 22.13+ (22.x), or 24+ and npm. Start from a clean checkout:

```sh
npm ci
npm run dev
```

Copy `.env.example` to `.env` to configure a waitlist endpoint. Leave the endpoint blank for browser-only development signups. Do not commit `.env` or private credentials. Tests mock HTTP and do not send form submissions.

Keep each behavior change focused and include tests for important success and failure paths. Make formatting-only changes separately when practical. Use your own author identity and describe real work; do not manufacture commit history or contributors.

Before opening a pull request:

```sh
npm run format
npm run lint
npm run format:check
npm test
npm run coverage
npm run typecheck
npm run build
```

Describe the behavior change and validation in the pull request. For visible UI changes, check the page at desktop and mobile widths and include a screenshot. For configuration changes, update `.env.example` and the README.

The coverage command enforces the same 60% gate as CI. Keep the threshold in place; add behavior tests instead of excluding untested modules. Container changes should also pass `docker compose --env-file .env.example up --build --detach --wait` and a GET to `/healthz`. Stop the test container afterward with `docker compose --env-file .env.example down`.
