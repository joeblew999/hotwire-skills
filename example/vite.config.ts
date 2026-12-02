import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite-plus";
import { voidPlugin } from "void";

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
  plugins: [voidPlugin(), tailwindcss()],
  server: {
    // IPv4, which the Android emulator reaches at 10.0.2.2. ("localhost" alone listens on ::1 on a Mac;
    // browsers, curl and the iOS simulator find 127.0.0.1 from "localhost" either way.)
    host: "127.0.0.1",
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
