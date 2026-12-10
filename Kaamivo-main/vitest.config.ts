import { mergeConfig } from "vite";
import { defineConfig } from "vitest/config";
import viteConfig from "./vite.config";

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      clearMocks: true,
      restoreMocks: true,
      coverage: {
        provider: "v8",
        reporter: ["text", "lcov", "json-summary"],
        include: ["src/**/*.{ts,tsx}", "server/**/*.mjs"],
        exclude: [
          "**/__tests__/**",
          "src/test/**",
          "src/vite-env.d.ts",
          "src/main.tsx",
        ],
        thresholds: { lines: 60, statements: 60, branches: 60, functions: 60 },
      },
    },
  }),
);
