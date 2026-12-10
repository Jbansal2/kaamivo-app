// Build-time settings electron-vite reads from .env at the repo root (never committed).
interface ImportMetaEnv {
  /** Google Cloud OAuth client ("Desktop app") for Connect Google Calendar */
  readonly MAIN_VITE_GOOGLE_CLIENT_ID?: string;
  /** that client's secret (Google treats it as public for desktop apps) */
  readonly MAIN_VITE_GOOGLE_CLIENT_SECRET?: string;
  /** Kaamivo's connected-apps broker (broker/ deployed to Cloudflare) */
  readonly MAIN_VITE_KAAMIVO_BROKER_URL?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
