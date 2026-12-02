import { existsSync, readFileSync } from "node:fs";
import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite-plus";
import type { Plugin } from "vite-plus";
import { voidPlugin } from "void";

// The dev certificate (mise run setup, or native/scripts/certs.sh): https for the dev server and preview, which the
// phone apps need. Without it, both serve http.
const https = existsSync(".certs/dev.pem")
  ? { cert: readFileSync(".certs/dev.pem"), key: readFileSync(".certs/dev-key.pem") }
  : undefined;

// In development, a change to code the server renders with (views, the router, the helpers) refreshes every open
// page, in the browser and in the phone apps, with Turbo's morphing refresh: the page updates in place and keeps its
// scroll. Vite's own hot updates cover the browser's code and the CSS. (src/main.client.ts listens.)
function hotwireRefresh(): Plugin {
  return {
    name: "hotwire-refresh",
    apply: "serve",
    handleHotUpdate({ file, server }) {
      const serverCode = /\/src\/(?!controllers\/|main\.client|live-stream-source).+\.tsx?$/.test(
        file,
      );
      if (serverCode && !file.endsWith(".test.tsx")) {
        server.ws.send({ type: "custom", event: "hotwire:refresh" });
      }
    },
  };
}

export default defineConfig({
  // JSX on the server is Hono's: it renders to an HTML string. There is no client framework.
  oxc: { jsx: { runtime: "automatic", importSource: "hono/jsx" } },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: [
      ...cloudflare.ignorePatterns,
      "**/dist/**",
      "**/.void/**",
      "**/.wrangler/**",
      "**/.cloudflare/**",
    ],
    // Hono's JSX writes HTML, not React: `class`, `for` and custom elements such as <turbo-frame> are
    // its attributes and tags, and a list needs no keys.
    rules: {
      "react/no-unknown-property": "off",
      "react/jsx-key": "off",
    },
  },
  plugins: [voidPlugin(), tailwindcss(), hotwireRefresh()],
  server: {
    // IPv4, which the Android emulator reaches at 10.0.2.2. ("localhost" alone listens on ::1 on a Mac;
    // browsers, curl and the iOS simulator find 127.0.0.1 from "localhost" either way.)
    host: "127.0.0.1",
    https,
    // The phone apps' projects and builds are not the web app's: changes there must not reload its pages.
    watch: { ignored: ["**/native/**"] },
  },
  test: {
    projects: [
      // npm test: the router's answers, in Node, with Cloudflare's bindings mocked.
      { extends: true, test: { name: "unit", include: ["src/**/*.test.{ts,tsx}"] } },
      // npm run test:browser: Turbo, Stimulus and the live stream in Chromium, against vp dev.
      {
        extends: true,
        test: {
          name: "browser",
          include: ["tests/**/*.test.ts"],
          globalSetup: ["tests/dev-server.ts"],
          testTimeout: 30_000,
          hookTimeout: 90_000,
        },
      },
    ],
  },
});
