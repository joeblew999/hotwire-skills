import { execFileSync } from "node:child_process";
import type { IncomingMessage, ServerResponse } from "node:http";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite-plus";
import type { Plugin, ViteDevServer } from "vite-plus";
import stimulusHMR from "vite-plugin-stimulus-hmr";
import { voidPlugin } from "void";
import { relaunchApps } from "./tasks/devices.ts";
import { devPortOf } from "./tasks/lib.ts";

// https for `vp dev` and `vp preview`, which the phone apps need: a certificate from mkcert's local CA (mkcert comes
// from mise), for localhost and 10.0.2.2, the Android emulator's address for this Mac. Made in .dev/certs/ the first
// time. `vp run setup:certs` makes this Mac, its browsers and Java trust the CA; the apps trust it by themselves.
// (Not vite-plugin-mkcert: it installs the CA in the system's trust store every time it makes a certificate, which
// asks for a password inside the dev server and fails on GitHub's macOS runners.)
function devHttps(): Plugin {
  const dir = fileURLToPath(new URL(".dev/certs/", import.meta.url));
  const [cert, key] = [join(dir, "dev.pem"), join(dir, "dev-key.pem")];
  let noMkcert = false;
  return {
    name: "dev-https",
    apply: "serve",
    config() {
      if (process.env.VITEST) {
        return;
      }
      if (!existsSync(cert)) {
        const hosts = ["localhost", "127.0.0.1", "::1", "10.0.2.2"];
        try {
          mkdirSync(dir, { recursive: true });
          execFileSync("mkcert", ["-cert-file", cert, "-key-file", key, ...hosts], {
            stdio: "ignore",
          });
        } catch {
          noMkcert = true;
          return;
        }
      }
      return { server: { https: { cert: readFileSync(cert), key: readFileSync(key) } } };
    },
    configResolved({ logger }) {
      if (noMkcert) {
        logger.warn("No mkcert (`mise install`): serving http, which the phone apps cannot load.");
      }
    },
  };
}

// In development, a change to code the server renders with (the routes, the components, the helpers) refreshes every open
// page, in the browser and in the phone apps, with Turbo's morphing refresh: the page updates in place and keeps its
// scroll. Vite's own hot updates cover the browser's code and the CSS. (src/main.client.ts listens.) The apps read
// a path configuration only when they start: a change to one opens them again, on this mode's devices.
//
// An app that could not load a page shows Hotwire Native's error screen, which holds no page for a refresh to reach:
// it stays there until someone retries. So the dev server opens its apps again when their pages can load again: when
// it starts (they could not reach it while it was down), and at the first change to the server's code after it
// answered an app's page with a server error. The test server leaves the apps to the flows.
function hotwireRefresh(mode: string): Plugin {
  const devices = mode === "development" ? "workspace" : "test";
  /** An app was answered with a server error, and holds its error screen. */
  let appFailed = false;
  /** When the server's code last changed. */
  let changedAt = 0;
  let reopening = Promise.resolve();
  function reopen(server: ViteDevServer, why: string): void {
    appFailed = false;
    reopening = reopening
      .then(() => relaunchApps(devices))
      .then((apps) => {
        if (apps.length > 0) {
          server.config.logger.info(`${why}: opened the ${apps.join(" and ")} app again`, {
            timestamp: true,
          });
        }
      });
  }
  return {
    name: "hotwire-refresh",
    apply: "serve",
    configureServer(server) {
      if (mode === "test") {
        return;
      }
      server.watcher.on("change", (file) => {
        if (relative(server.config.root, file).startsWith("public/configurations/")) {
          reopen(server, "Path configuration changed");
        }
      });
      server.httpServer?.once("listening", () => reopen(server, "The dev server started"));
      // Every answer, whichever plugin's middleware gives it (Void's comes before any added here).
      server.httpServer?.on("request", (request: IncomingMessage, response: ServerResponse) => {
        const startedAt = Date.now();
        response.once("finish", () => {
          const page =
            /(Turbo|Hotwire) Native/.test(request.headers["user-agent"] ?? "") &&
            (request.headers.accept ?? "").includes("text/html");
          if (!page || response.statusCode < 500) {
            return;
          }
          // The code changed while this request ran: it may load now. Otherwise the next change tries.
          if (changedAt > startedAt) {
            reopen(server, "The server's code changed");
          } else {
            appFailed = true;
          }
        });
      });
      // After Vite's own middleware and Void's: an error in an answer that had already begun is a live stream
      // (/live) cut off by a restart, not a page that failed. Vite would show it over every open page, and keep it
      // for the first page to open after the restart.
      return () => {
        server.middlewares.use(
          (
            error: unknown,
            _request: IncomingMessage,
            response: ServerResponse,
            next: (error?: unknown) => void,
          ) => {
            if (response.headersSent) {
              response.end();
            } else {
              next(error);
            }
          },
        );
      };
    },
    handleHotUpdate({ file, server }) {
      // Matched from the project's root: the absolute path can hold another src/ (~/go/src/…).
      const path = relative(server.config.root, file);
      // The routes, the middleware, and all of src/ but the browser's own code.
      const serverCode =
        /^(routes|middleware)\/.+\.tsx?$/.test(path) ||
        /^src\/(?!controllers\/|main\.client|live-stream-source|auth-client).+\.tsx?$/.test(path);
      if (serverCode && !path.endsWith(".test.tsx")) {
        changedAt = Date.now();
        server.ws.send({ type: "custom", event: "hotwire:refresh" });
        if (appFailed) {
          reopen(server, "The server's code changed");
        }
      }
    },
  };
}

// A task that is never cached: these drive devices and servers, and only an uncached task gets the whole environment
// (JAVA_HOME, ANDROID_HOME…). Several commands run one after another. The tasks' code is in tasks/. Every one but
// the workspace takes `--mode agent` after its name, for the agent's dev server and devices (tasks/lib.ts).
function task(...command: Array<string>) {
  return { command, cache: false };
}

// Vite's mode says who runs the app, on the same code: "development" (`vp dev`) is the developer, "agent"
// (`vp dev --mode agent`) an agent working beside them, "test" the server the test runs serve. Each has its own
// data, port and devices (tasks/devices.ts), so they can all run at once without touching each other's.
// VOID_REMOTE=0, Void's switch, keeps the agent's and the tests' data local whatever void.config.ts says.
export default defineConfig(({ mode }) => {
  const own = mode === "agent" || mode === "test";
  if (own) {
    process.env.VOID_REMOTE = "0";
    // Cloudflare's local runtime fills request.cf from this Mac's real location (country, city, network), which the
    // pages' footer and so the guide's screenshots would show: these modes get its fixed placeholder (DFW) instead.
    process.env.CLOUDFLARE_CF_FETCH_ENABLED = "false";
  }
  return {
    // Each mode's own copy of the dependencies Vite prebundles (node_modules/.vite by default): a dev server whose
    // copy another mode's server rebuilt answers every request with an error.
    cacheDir: own ? `node_modules/.vite/${mode}` : undefined,
    // JSX on the server is Hono's: it renders to an HTML string. There is no client framework.
    oxc: { jsx: { runtime: "automatic", importSource: "hono/jsx" } },
    // `vp check` is the one static check: formatting, lint, and the TypeScript types. Drizzle's migration records,
    // which `void db generate` writes, stay as it writes them.
    fmt: { ignorePatterns: ["db/migrations/meta/**"] },
    lint: {
      options: { typeAware: true, typeCheck: true },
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
      overrides: [
        // The flows' scripts run in Maestro, which gives them `http` and the flow's variables.
        {
          files: ["tests/*.js"],
          globals: {
            http: "readonly",
            output: "writable",
            APP_URL: "readonly",
            INBOX_TOKEN: "readonly",
            EMAIL: "readonly",
            TEXT: "readonly",
          },
        },
        // The tasks run in Node and talk to the terminal.
        { files: ["tasks/*.ts"], env: { node: true }, rules: { "no-console": "off" } },
      ],
    },
    plugins: [
      // Void keeps the local data (D1, KV, R2) in .void/; the agent's in .void/agent, the tests' in .void/test (Void's
      // persistTo).
      voidPlugin({ persistTo: own ? `.void/${mode}` : undefined }),
      tailwindcss(),
      devHttps(),
      hotwireRefresh(mode),
      // A saved Stimulus controller replaces the running one, without reloading the page.
      stimulusHMR(),
    ],
    server: {
      // IPv4, which the Android emulator reaches at 10.0.2.2. ("localhost" alone listens on ::1 on a Mac;
      // browsers, curl and the iOS simulator find 127.0.0.1 from "localhost" either way.)
      host: "127.0.0.1",
      // Each mode's own port, always: the apps are built with it, and a dev server that moved to the next port would
      // leave them on another mode's server. A second dev server in a mode fails instead.
      port: devPortOf(mode),
      strictPort: true,
      // The phone apps' projects and builds, and what the tasks make, are not the web app's: changes there must not
      // reload its pages.
      watch: { ignored: ["**/native/**", "**/.dev/**"] },
    },
    // The browser bundle's entry, which no index.html names (Void renders the pages): the dev server looks through it
    // for the dependencies to bundle (Turbo, Stimulus, the bridge) as it starts, not when the first page asks for them.
    environments: { client: { optimizeDeps: { entries: ["src/main.client.ts"] } } },
    // vp test: the routes' answers, in Node, with Cloudflare's bindings mocked. What the browser does is checked by
    // the Maestro flows in tests/ (vp run test:browser).
    test: { include: ["src/**/*.test.{ts,tsx}"] },
    // Before each commit (`vp run setup:hooks` turns the hook on): the staged files formatted, linted and type
    // checked, fixed where it can, as `vp check --fix` does to all of them.
    staged: { "*": "vp check --fix" },
    // The tasks: `vp run <name>` (`vp run` alone lists them), with arguments after the name passed on.
    run: {
      tasks: {
        // Once, after `mise install` and `vp install`.
        setup: task(
          "vp run setup:hooks",
          "vp run setup:certs",
          "vp run setup:ios",
          "vp run setup:android",
        ),
        // The git hook that runs `vp staged` before each commit (.vite-hooks/pre-commit).
        "setup:hooks": task("vp config --no-agent"),
        // mkcert's CA, trusted by this machine, its browsers and Java (Maestro). Asks for your password once.
        "setup:certs": task("node tasks/setup.ts certs"),
        // Xcode's first-launch setup, the iOS simulator, and the tests' own simulator.
        "setup:ios": task("node tasks/setup.ts ios"),
        // The Android SDK packages, the emulator and the tests' own emulator (a few GB).
        "setup:android": task("node tasks/setup.ts android"),
        // The developer's: the dev server, the web app's window, the emulator and the simulator with the apps, tiled.
        workspace: task("node tasks/workspace.ts"),
        // An app installed and opened on this mode's device, against its dev server (or HOTWIRE_URL).
        ios: task("node tasks/ios.ts"),
        android: task("node tasks/android.ts"),
        // The apps' builds, which those run, cached by Vite Task: built again only when the app's files or its address
        // (the argument after the name) changed, and otherwise restored from the cache, one entry for each address.
        "generate:ios": {
          command: "xcodegen generate --quiet",
          cwd: "native/ios",
          cache: {
            input: ["native/ios/project.yml", "native/ios/App/**", "!native/ios/App/Info.plist"],
            output: ["native/ios/HotwireExample.xcodeproj/**", "native/ios/App/Info.plist"],
          },
        },
        "build:ios": {
          command:
            "xcodebuild -project HotwireExample.xcodeproj -scheme App -configuration Debug -destination 'generic/platform=iOS Simulator' -derivedDataPath build -quiet build",
          cwd: "native/ios",
          dependsOn: ["generate:ios"],
          cache: {
            input: [
              "native/ios/App/**",
              "native/ios/HotwireExample.xcodeproj/**",
              "public/configurations/ios_v1.json",
            ],
            output: ["native/ios/build/Build/Products/Debug-iphonesimulator/HotwireExample.app/**"],
            untrackedEnv: ["DEVELOPER_DIR"],
          },
        },
        "build:android": {
          command: "./gradlew --quiet assembleDebug",
          cwd: "native/android",
          cache: {
            // The app's assets are the server's public/ (app/build.gradle.kts).
            input: [
              "native/android/app/src/**",
              "native/android/**/*.gradle.kts",
              "native/android/gradle/**",
              "public/**",
            ],
            output: ["native/android/app/build/outputs/apk/debug/app-debug.apk"],
            untrackedEnv: ["JAVA_HOME", "ANDROID_HOME", "ANDROID_SDK_ROOT"],
          },
        },
        // The fast loop: the flows on what this mode runs, no build. A name runs one flow; --watch runs again.
        "flows:web": task("node tasks/flows.ts web"),
        "flows:ios": task("node tasks/flows.ts ios"),
        "flows:android": task("node tasks/flows.ts android"),
        // The flows against the test server (a dev server in test mode), with data of its own, on the tests' own
        // devices. The browser's are cached by Vite Task: run again only when the app, its flows or what runs them
        // changed, and otherwise the last pass is replayed. The phone apps' are not, as they hang on devices, which no file describes.
        "test:browser": {
          command: "node tasks/web.ts",
          cache: {
            input: [
              "src/**",
              "routes/**",
              "middleware/**",
              "db/**",
              "public/**",
              "tests/**",
              // The root files the server loads: sign-in (Better Auth's settings) and the variables it reads.
              "auth.ts",
              "env.ts",
              "tasks/lib.ts",
              "tasks/web.ts",
              "vite.config.ts",
              "void.config.ts",
              "package-lock.json",
            ],
            // Its screenshots, which a cache hit puts back.
            output: [".dev/maestro/web/**"],
          },
        },
        "test:ios": task("node tasks/ios.ts --test"),
        "test:android": task("node tasks/android.ts --test"),
        // A video of each phone flow (or the one named after it), in .dev/videos/ (tasks/record.ts).
        record: task("node tasks/record.ts"),
        // What CI runs (.github/workflows/check.yml), and the same here: the static check, the routes' tests, the
        // production build, and the browser's flows.
        ci: task("vp check", "vp test run", "vp build", "vp run test:browser"),
        // Everything, before a pull request: what CI runs, then the phone apps' flows, which only a Mac runs. One
        // after another, as the test runs share the test server and its data.
        "test:all": task("vp run ci", "vp run test:ios", "vp run test:android"),
      },
    },
  };
});
