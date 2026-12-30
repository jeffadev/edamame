/// <reference types="vitest/config" />
import { resolve } from "node:path"

import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// By path, not by package name: Node loads this file and can't import a
// TypeScript package, but Vite bundles relative imports first.
import {
  DEFAULT_SERVER_PORT,
  DEFAULT_WEB_DEV_PORT,
} from "../../packages/shared/src/routes.ts"
import { serviceWorker } from "./service-worker/plugin.ts"

const SERVER_URL =
  process.env.EDAMAME_SERVER_URL ??
  `http://127.0.0.1:${String(DEFAULT_SERVER_PORT)}`

export default defineConfig({
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    serviceWorker(),
  ],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    port: DEFAULT_WEB_DEV_PORT,
    strictPort: true,
    // Vite's proxy pipes responses straight through, so the SSE stream at
    // /api/events is never buffered.
    proxy: {
      "/api": {
        target: SERVER_URL,
        // The live screen is a WebSocket.
        ws: true,
        timeout: 0,
        proxyTimeout: 0,
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
  },
})
