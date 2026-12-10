import { resolve } from "node:path";
import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import react from "@vitejs/plugin-react";

const shared = { "@shared": resolve(__dirname, "src/shared") };

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: shared },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: { alias: shared },
    // sandboxed preloads must be a single CommonJS file
    build: { rollupOptions: { output: { format: "cjs" } } },
  },
  renderer: {
    server: { host: "127.0.0.1", port: 5174, strictPort: true },
    root: "src/renderer",
    resolve: { alias: shared },
    plugins: [react()],
  },
});
