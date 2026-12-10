import { defineConfig } from "vitest/config";

// its own config, so the app's config at the repo root isn't used
export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
