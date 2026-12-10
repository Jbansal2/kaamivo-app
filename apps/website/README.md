# Kaamivo — landing page

React 19 + TypeScript + Vite. A single prerendered landing page for Kaamivo, with a Windows download.

## Run locally

Node.js 20.19+ (20.x), 22.13+ (22.x), or 24+.

```sh
npm ci
npm run dev        # http://localhost:5173
```

## Windows download setup (required before going live)

Every "Download for Windows" button points to one link:

- Put the installer at `public/downloads/Kaamivo-Setup.exe` and it is served from this site, **or**
- copy `.env.example` to `.env` and set `VITE_WINDOWS_DOWNLOAD_URL` to a hosted file (for example a GitHub Releases asset).

Rebuild after changing it.

## Build and deploy

```sh
npm run build      # type-checks and writes the site to dist/
npm run preview    # preview the production build locally
```

Upload `dist/` to any static host (Vercel, Netlify, Cloudflare Pages, S3). Set `VITE_WINDOWS_DOWNLOAD_URL` in the host's environment settings before building, or ship the installer in `public/downloads/`.
Or run it yourself with `npm start` (serves `dist/` on port 4173, set `PORT` to change it).

## Project structure

- `src/main.tsx` — entry point.
- `src/landing/` — page sections: hero, live agent demo, how it works, features, FAQ, closing CTA.
- `src/shared/` — brand logo, agent type and the global theme (`context-theme.css`).
- `public/` — images, favicon and the social share image (`og-image.png`).
- `output/branding/` — original Kaamivo logo files (not used by the build).

## Verification

```sh
npm ci
npm run lint
npm run format:check
npm test
npm run coverage
npm run typecheck
npm run build
```

`npm test` runs Vitest once, using jsdom and React Testing Library. `npm run test:watch` watches for changes. Tests cover navigation and dialogs, FAQ interaction, agent selection/search and recent-chat ordering, chat timing and cancellation, form validation/failures/retries, error tracking, and the static server. Form and Sentry requests are mocked; server tests make real loopback HTTP requests against a temporary site.

`npm run coverage` uses V8 and enforces **60% for each of lines, statements, branches and functions** across application and server modules, including untested files. It writes text, LCOV and JSON summary reports to `coverage/`. Tests, browser test stubs, declarations and the `main.tsx` mounting entry point are excluded. WebGL rendering is tested only through its browser fallback; GPU rendering still needs browser QA.

To verify the gate itself, run only a small subset: `npm run coverage -- src/landing/__tests__/Faq.test.tsx`. That test passes but the command must exit nonzero because overall coverage falls below 60%. Run the full `npm run coverage` afterward to regenerate the complete report.

GitHub Actions runs lint, test, and build jobs on every push and pull request. The lint job also checks formatting; the test job enforces coverage and uploads its report; the build job checks types and audits dependencies. A container smoke job then builds the production image, waits for its health check and requests `/healthz`. Dependabot checks npm packages and GitHub Actions weekly. CI configuration runs once pushed to GitHub; a local pass does not establish a hosted Actions result. Branch protection must be configured by a repository administrator; the workflow does not enforce merge rules by itself.

Use `npm run format` before submitting a change. Keep unrelated formatting and behavior changes in separate commits when practical. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Architecture

```mermaid
flowchart TD
  Entry[main.tsx] --> Page[Landing.tsx]
  Entry --> Analytics[Vercel Analytics]
  Page --> Hero[HeroTitle + HeroWater]
  Page --> Workspace[AgentWorkspace + AnimatedAgentChat]
  Page --> Sections[CrewSteps + CrewFeatures + Faq + FirstAgentCta]
  Page --> Brief[BriefDialog]
  Page --> Download[Download for Windows link]
  Brief --> Download[Local text download]
```

The landing page composes independent sections under `src/landing/`. Shared branding, agent keys and theme styles live under `src/shared/`. `agentCatalog.ts` owns the typed agent profiles and demo narratives used by both the sidebar and conversations. The workspace chat is a scripted illustration with fictional data, not a connected agent service. The project brief is generated in the browser and is never submitted. No form on the page sends data anywhere.

Vite serves development assets and builds the static `dist/` directory. `server.mjs` is an optional static production server; it does not process form submissions or run agents. A static host does not need this Node server.

## Configuration and error handling

| Variable                    | Used by                 | Purpose                                                                                   |
| --------------------------- | ----------------------- | ----------------------------------------------------------------------------------------- |
| `VITE_WINDOWS_DOWNLOAD_URL` | Vite, at build time     | Link for every "Download for Windows" button. Defaults to `/downloads/Kaamivo-Setup.exe`. |
| `VITE_SENTRY_DSN`           | Vite, at build time     | Optional public Sentry project DSN. Blank disables reporting.                             |
| `PORT`                      | `npm start`, at runtime | Static HTTP server port; defaults to `4173`.                                              |

Values prefixed with `VITE_` are embedded in the public client bundle. Never place secrets in them. Rebuild after changing `VITE_WINDOWS_DOWNLOAD_URL`.

Page-render failures use `src/shared/log.ts`. Console diagnostics use fixed event identifiers. When `VITE_SENTRY_DSN` is configured, error events are also forwarded to Sentry; warnings remain local. `AppErrorBoundary` provides a reload link after a React render failure. This minimal setup reports known error categories, not full debugging stack traces.

Sentry initializes only with a nonblank DSN. Automatic integrations, replay and request instrumentation are not enabled. Data collection for user information, cookies, headers, bodies and query parameters is disabled. `beforeSend` rebuilds each event from an allowlist of fixed messages, event ID, timestamp and severity, discarding user context, exception details, breadcrumbs and URLs. No names, emails, form fields or response bodies are attached. To enable reporting, create your own Sentry project, set its public DSN in the build environment and rebuild; verify events in your own Sentry dashboard. Tests do not contact Sentry.

The Node server exposes `GET /healthz`: it returns `200` with `{"status":"ok"}` when the built index exists, and `503` otherwise. Static-only deployments can use their host's own health checks.

`@vercel/analytics` is rendered by `src/main.tsx` using its React `Analytics` component. It provides page analytics on supported deployments; it does not replace application error reporting. Verify analytics in your deployment environment rather than assuming local page views are collected.

## Docker startup

With Docker Desktop or Docker Engine running:

```sh
docker compose up --build --detach --wait
```

Open http://localhost:4173. Compose reads `.env` if present; `.env.example` lists the public build settings. This static application has no database or local backing services. Set `VITE_WINDOWS_DOWNLOAD_URL` before building if the installer is hosted elsewhere: client configuration is embedded in the bundle, not read at container runtime.

The multi-stage image builds with Node 22, then serves only `dist/` and the static-server modules as the nonroot `node` user. Compose publishes to loopback, uses a read-only filesystem, drops capabilities and enables the readiness health check. Build context excludes `.env`, test fixtures, generated assets and local dependencies.

```sh
curl --fail http://localhost:4173/healthz
docker compose logs web
docker compose down
```

Use `PORT=4180` in `.env` to change the host port (the container still listens on 4173). Rebuild with `docker compose up --build --detach --wait` after changing `VITE_WINDOWS_DOWNLOAD_URL` or `VITE_SENTRY_DSN`.

## Search and crawler readiness

The production build renders the same React tree to static HTML for the single homepage. The browser hydrates that HTML for interactive demos. The homepage has an SEO title, description, canonical URL, absolute social image and matching Organization/WebSite/WebPage structured data. The demo content is illustrative and the homepage identifies early-access limitations; there are no fabricated prices, ratings or customer results in the markup.

The canonical origin is `https://www.kaamivo.com`, matching the live site's redirect. `src/seo/pages.ts` lists only the homepage as indexable. `src/prerender.tsx` owns head generation, while `scripts/prerender.mjs` writes HTML, a standard not-found response and a single-URL `sitemap.xml` into `dist/`. `public/robots.txt` permits public crawling and points to the sitemap. Unknown paths return a real 404 on the Node server. Vercel uses directory index pages and trailing-slash redirects.

```sh
npm run build
npm run check:seo
```

The SEO check validates all generated pages without executing their browser JavaScript: visible text, one primary heading, unique titles, canonical/social URLs, JSON-LD, crawlable internal links, robots directives and sitemap membership. Unit tests also check that hydration reuses the generated HTML without recoverable React errors. GitHub CI runs the build-output SEO check.

Vercel preview builds (`VERCEL_ENV=preview`) receive `noindex, follow`; production builds allow indexing. To verify preview output locally, set `VERCEL_ENV=preview` for both build and SEO checks. Avoid deploying that preview build as production.

After deployment, submit `https://www.kaamivo.com/sitemap.xml` in the verified `kaamivo.com` Search Console property. Use URL Inspection for the homepage; check Google's selected canonical and indexing status. Re-submit a crawl request when content materially changes, not repeatedly. Watch the Pages report and performance queries as Google processes the site. Check that CDN bot rules do not block genuine search crawlers. Search Console verification or account credentials are never embedded in the repository.

Indexability and structured data do not guarantee ranking or inclusion. Google says the same SEO fundamentals apply to its AI search features: helpful visible text, crawlability and accurate structured data. See [Google's AI search guidance](https://developers.google.com/search/docs/appearance/ai-features). No special AI files, keyword stuffing, fake mentions or paid-link schemes are used.
