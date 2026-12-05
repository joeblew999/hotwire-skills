import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer as createHttpsServer } from "node:https";
import { homedir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite-plus";
import type { Plugin, ViteDevServer } from "vite-plus";
import stimulusHMR from "vite-plugin-stimulus-hmr";
import { voidPlugin } from "void";
import { relaunchApps } from "./tasks/devices.ts";
import { devHostOf, devPortOf, devUrlOf, flowFolder, flowNames, modes } from "./tasks/lib.ts";
import type { Platform } from "./tasks/lib.ts";

/** Where iOS asks a name which apps may keep its passkeys (routes/.well-known/). */
const association = "/.well-known/apple-app-site-association";

// iOS gives the app a passkey only if the server's name names the app, and it asks the name itself: on port 443,
// never on the port the pages are at. So on a Mac, where the simulator is, a dev server answers on 443 too, with that
// one file. macOS lets any process have a port under 1024 that listens on every address of the Mac (on its own
// address alone it must be root). The modes' servers share the port: the first has it and answers for every name,
// as the file names the app and not the server, and the others try again until it stops.
function answerIos(server: ViteDevServer): void {
  const tls = server.config.server.https;
  if (!tls || process.platform !== "darwin") {
    return;
  }
  const listener = createHttpsServer(tls, (request, response) => {
    if (request.url === association) {
      server.config.logger.info(`  iOS asked which app ${request.headers.host} names (port 443).`);
      server.middlewares(request, response);
    } else {
      response.writeHead(404).end();
    }
  });
  let again: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  listener.on("error", () => {
    // Another mode's server has the port, or another program.
    again = setTimeout(() => {
      listener.close();
      listener.listen(443);
    }, 5000);
    again.unref();
  });
  listener.listen(443);
  const close = server.close.bind(server);
  server.close = async () => {
    if (!closed) {
      closed = true;
      clearTimeout(again);
      listener.removeAllListeners("error");
      listener.on("error", () => {});
      listener.close();
    }
    await close();
  };
}

// https for `vp dev` and `vp preview`, which the phone apps need: a certificate from mkcert's local CA (mkcert comes
// from mise), for each mode's name under .localhost (tasks/lib.ts, devHostOf) and for localhost itself. Made in
// .dev/certs/ the first time, and again when the names change. `vp run setup:certs` makes this Mac, its browsers and
// Java trust the CA; the apps trust it by themselves.
// (Not vite-plugin-mkcert: it installs the CA in the system's trust store every time it makes a certificate, which
// asks for a password inside the dev server and fails on GitHub's macOS runners.)
function devHttps(): Plugin {
  const dir = fileURLToPath(new URL(".dev/certs/", import.meta.url));
  const [cert, key] = [join(dir, "dev.pem"), join(dir, "dev-key.pem")];
  // The names the certificate on disk was made for.
  const madeFor = join(dir, "dev.hosts");
  let noMkcert = false;
  return {
    name: "dev-https",
    apply: "serve",
    config() {
      if (process.env.VITEST) {
        return;
      }
      const hosts = [...modes.map(devHostOf), "localhost", "127.0.0.1", "::1"];
      const made = existsSync(madeFor) ? readFileSync(madeFor, "utf8") : "";
      if (!existsSync(cert) || made !== hosts.join("\n")) {
        try {
          mkdirSync(dir, { recursive: true });
          execFileSync("mkcert", ["-cert-file", cert, "-key-file", key, ...hosts], {
            stdio: "ignore",
          });
          writeFileSync(madeFor, hosts.join("\n"));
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
    // Vite lists every name in the certificate as this server's address. The developer is shown one, this mode's
    // own: the address the browser and both phone apps open, whose cookies and passkeys are that name's.
    configureServer(server) {
      answerIos(server);
      const printUrls = server.printUrls.bind(server);
      server.printUrls = () => {
        const all = server.resolvedUrls;
        if (all && !noMkcert) {
          server.resolvedUrls = { local: [`${devUrlOf(server.config.mode)}/`], network: [] };
        }
        printUrls();
        server.resolvedUrls = all;
      };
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
  /** An app was answered with a server error, and holds its error screen. */
  let appFailed = false;
  /** When the server's code last changed. */
  let changedAt = 0;
  let reopening = Promise.resolve();
  function reopen(server: ViteDevServer, why: string): void {
    appFailed = false;
    reopening = reopening
      .then(() => relaunchApps(mode))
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

// Which files a Maestro flow's pages are made of, so that a change runs the flows it can break and no others. The
// command that runs a flow (tasks/lib.ts, runFlow) takes a turn on this server: POST /__hotwire/flows before the flow,
// DELETE /__hotwire/flows/<id> after it, which answers with the project's files the server used in between. The turn
// lasts while the POST's answer stays open, so a run that is stopped (Ctrl-C) gives its turn up by itself. Vite
// knows the files:
//   - It keeps each module it has handed out, with the code it made of it. The turn starts by dropping that code from
//     every module of the project, and by having the Worker load its modules afresh. So at the turn's end, a module
//     that has code again was asked for during the turn: by the Worker, which loads a route's file when a request
//     first needs it (Void's file routes) and what that file imports with it, or by the browser.
//   - A file of public/ is used when a request names it.
// Other clients of the server (an open app, a browser) add their files to a turn: a flow then runs again for a change
// it did not need, never the other way round.
function flowTrace(): Plugin {
  return {
    name: "flow-trace",
    apply: "serve",
    // Before Void's plugin, whose middleware answers every path.
    enforce: "pre",
    configureServer(server) {
      const { root, publicDir } = server.config;
      let turn:
        | {
            id: string;
            flow: string;
            startedAt: number;
            served: Set<string>;
            held?: ServerResponse;
          }
        | undefined;
      /** The project's own modules: not a dependency's, not what Void generates (.void/). */
      function* modules() {
        for (const environment of Object.values(server.environments)) {
          for (const module of environment.moduleGraph.idToModuleMap.values()) {
            const path = module.file ? relative(root, module.file) : "..";
            if (!path.startsWith("..") && !/(^|\/)(node_modules|\.void)\//.test(path)) {
              yield { environment, module, path };
            }
          }
        }
      }
      server.httpServer?.on("request", (request: IncomingMessage) => {
        if (!turn || !publicDir) {
          return;
        }
        const { pathname } = new URL(request.url ?? "/", "http://localhost");
        const file = join(publicDir, decodeURIComponent(pathname));
        if (file.startsWith(publicDir + sep) && existsSync(file) && statSync(file).isFile()) {
          turn.served.add(relative(root, file));
        }
      });
      /** Whether the Worker holds a module of the project's. */
      function workerLoaded() {
        for (const { environment, module } of modules()) {
          if (environment.name !== "client" && module.transformResult !== null) {
            return true;
          }
        }
        return false;
      }
      async function start(flow: string) {
        turn = { id: randomUUID(), flow, startedAt: Date.now(), served: new Set() };
        const loaded = workerLoaded();
        for (const { environment, module } of modules()) {
          environment.moduleGraph.invalidateModule(module);
        }
        for (const environment of Object.values(server.environments)) {
          if (environment.name !== "client") {
            environment.hot.send({ type: "full-reload" });
          }
        }
        // The Worker has begun again when it has asked for a module: a request the old one still answered would
        // leave its route's file out of the turn.
        for (let waited = 0; loaded && !workerLoaded() && waited < 5000; waited += 50) {
          await sleep(50);
        }
        return turn.id;
      }
      function stop(startedAt: number, served: Set<string>) {
        const files = new Set(served);
        let worker = 0;
        for (const { environment, module, path } of modules()) {
          if (module.transformResult !== null) {
            files.add(path);
            worker += environment.name === "client" ? 0 : 1;
          }
        }
        const used = [...files].filter((file) => existsSync(join(root, file))).sort();
        return {
          files: used,
          changed: used.filter((file) => statSync(join(root, file)).mtimeMs > startedAt),
          // How many of them the Worker loaded: none means this did not see what the server ran.
          worker,
        };
      }
      server.middlewares.use(
        "/__hotwire/flows",
        (request: IncomingMessage, response: ServerResponse) => {
          const answer = (status: number, body: unknown) => {
            response.statusCode = status;
            response.setHeader("Content-Type", "application/json");
            response.end(JSON.stringify(body));
          };
          // Only the flows' command asks. A page in a browser, which could take a turn and keep it, says where it is
          // from: no such request is answered.
          if (
            request.headers.origin !== undefined ||
            request.headers["sec-fetch-site"] !== undefined
          ) {
            answer(403, {});
            return;
          }
          // The path after /__hotwire/flows.
          const url = new URL(request.url ?? "/", "http://localhost");
          if (request.method === "POST") {
            // One flow at a time: its files are told from the time it ran.
            if (turn) {
              answer(409, { holder: turn.flow });
              return;
            }
            // The answer stays open for the turn: when the task goes without ending it, so does its turn.
            let id: string | undefined;
            let gone = false;
            const giveUp = () => {
              if (id !== undefined && turn?.id === id) {
                turn = undefined;
              }
            };
            response.on("close", () => {
              gone = true;
              giveUp();
            });
            void start(url.searchParams.get("name") ?? "a flow").then((started) => {
              id = started;
              if (gone) {
                giveUp();
                return;
              }
              response.statusCode = 200;
              response.setHeader("Content-Type", "application/json");
              response.write(`${JSON.stringify({ id })}\n`);
              if (turn?.id === id) {
                turn.held = response;
              }
            });
          } else if (request.method === "DELETE" && turn && url.pathname === `/${turn.id}`) {
            const { startedAt, served, held } = turn;
            turn = undefined;
            held?.end();
            answer(200, stop(startedAt, served));
          } else {
            answer(404, {});
          }
        },
      );
    },
  };
}

// The flows' tasks: for each file in flows/, one for the browser and one for each phone app (flow:web:about,
// flow:ios:about, flow:android:about), and one that stands for all of a platform's (flow:web), which `vp run flows:*` and `vp run test:*` run, with the mode in FLOWS_MODE (tasks/lib.ts).
// Vite Task keeps each flow's pass with the files that task read, which are the files the flow was made of
// (tasks/flow.ts), for each mode's server apart; a pass is replayed, with its screenshots, until one of those files
// changes. Not what the task and the server keep for themselves (.dev/, .void/) nor the dependencies, which
// package-lock.json stands for.
type FlowTask = {
  command: string;
  dependsOn?: Array<string>;
  cache:
    | false
    | {
        env: Array<string>;
        untrackedEnv: Array<string>;
        input: Array<string | { auto: boolean }>;
        output: Array<string>;
      };
};
function flowTasks(platform: Platform) {
  const names = flowNames();
  const tasks = new Map<string, FlowTask>();
  tasks.set(`flow:${platform}`, {
    command: `node tasks/flow.ts ${platform}`,
    dependsOn: names.map((name) => `flow:${platform}:${name}`),
    cache: false,
  });
  for (const name of names) {
    tasks.set(`flow:${platform}:${name}`, {
      command: `node tasks/flow.ts ${platform} ${name}`,
      cache: {
        env: ["FLOWS_MODE"],
        // Where the command that runs the flows answers (tasks/lib.ts, runFlows): a new address each run.
        untrackedEnv: ["FLOWS_RUNNER"],
        input: [{ auto: true }, "!.dev/**", "!.void/**", "!node_modules/**"],
        // This mode's folder alone: a replay puts back every file its output names, another mode's included.
        output: [`${flowFolder(platform, name)}/**`],
      },
    });
  }
  return Object.fromEntries(tasks);
}

// A task that is never cached: these drive devices and servers, and only an uncached task gets the whole environment
// (JAVA_HOME, ANDROID_HOME…). Several commands run one after another. The tasks' code is in tasks/. Every one but
// the workspace takes `--mode agent` after its name, for the agent's dev server and devices (tasks/lib.ts).
function task(...command: Array<string>) {
  return { command, cache: false };
}

// The Android app a dev server's pages run in is a debug build, which Android's tools sign with this Mac's own debug
// key. A passkey from the app names that key as where it was asked for, and the server takes it only from the key
// it knows (auth.ts, ANDROID_SHA256_FINGERPRINT). The key's fingerprint, read with the JDK's keytool (mise) and
// kept in .dev/ until the key changes.
function androidDebugKey(): string | undefined {
  const keystore = join(homedir(), ".android/debug.keystore");
  if (!existsSync(keystore)) {
    return undefined;
  }
  const kept = fileURLToPath(new URL(".dev/android-debug-key", import.meta.url));
  const stamp = String(statSync(keystore).mtimeMs);
  const [at, known] = existsSync(kept) ? readFileSync(kept, "utf8").split("\n") : [];
  if (at === stamp && known) {
    return known;
  }
  try {
    const listed = execFileSync(
      "keytool",
      ["-list", "-v", "-keystore", keystore, "-storepass", "android", "-alias", "androiddebugkey"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    const key = /SHA256:\s*([0-9A-F:]+)/.exec(listed)?.[1];
    if (key) {
      mkdirSync(dirname(kept), { recursive: true });
      writeFileSync(kept, `${stamp}\n${key}`);
    }
    return key;
  } catch {
    return undefined;
  }
}

// Vite's mode says who runs the app, on the same code: "development" (`vp dev`) is the developer, "agent"
// (`vp dev --mode agent`) an agent working beside them, "test" the server the test runs serve. Each has its own
// data, port and devices (tasks/devices.ts), so they can all run at once without touching each other's.
// VOID_REMOTE=0, Void's switch, keeps the agent's and the tests' data local whatever void.config.ts says.
export default defineConfig(({ mode, command }) => {
  const own = mode === "agent" || mode === "test";
  // A dev server is told the debug key, unless the shell or .env names a key (Void reads both, the shell first).
  const named = "ANDROID_SHA256_FINGERPRINT";
  if (command === "serve" && !process.env.VITEST && !process.env[named]) {
    const key = loadEnv(mode, import.meta.dirname, named)[named] ?? androidDebugKey();
    if (key) {
      process.env[named] = key;
    }
  }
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
          files: ["flows/*.js"],
          globals: {
            http: "readonly",
            output: "writable",
            APP_URL: "readonly",
            INBOX_TOKEN: "readonly",
            READER: "readonly",
            EMAIL: "readonly",
            TEXT: "readonly",
            OTP: "readonly",
            COOKIE: "readonly",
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
      flowTrace(),
      // A saved Stimulus controller replaces the running one, without reloading the page.
      stimulusHMR(),
    ],
    server: {
      // IPv4, where `adb reverse` sends an Android emulator's port. ("localhost" alone listens on ::1 on a Mac;
      // browsers, Node and the iOS simulator find 127.0.0.1 from a name under .localhost either way.) Vite answers
      // to localhost and every name under .localhost by itself (server.allowedHosts).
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
    // the Maestro flows in flows/ (vp run test:web, and test:ios and test:android for the phone apps).
    test: { include: ["src/**/*.test.{ts,tsx}"] },
    // Before each commit (`vp run setup:hooks` turns the hook on): the staged files formatted, linted and type
    // checked, fixed where it can, as `vp check --fix` does to all of them.
    staged: { "*": "vp check --fix" },
    // The tasks: `vp run <name>` (`vp run` alone lists them), with arguments after the name passed on.
    run: {
      tasks: {
        // Once, after `mise install` and `vp install`: what every developer needs, in a minute. What only the phone
        // apps need is installed and made the first time one is asked for (setup:ios, setup:android, below).
        setup: task(
          "vp run setup:hooks",
          "vp run setup:certs",
          "vp run setup:claude",
          "vp run setup:data",
        ),
        // The git hook that runs `vp staged` before each commit (.vite-hooks/pre-commit).
        "setup:hooks": task("vp config --no-agent"),
        // mkcert's CA, trusted by this machine, its browsers and Java (Maestro). Asks for your password once.
        "setup:certs": task("node tasks/setup.ts certs"),
        // The stack's Claude Code plugins, which .claude/settings.json names, installed for this folder, or brought up
        // to date: a project's settings alone install none. Without Claude Code, it says so and does nothing.
        "setup:claude": task("node tasks/setup.ts claude"),
        // What each phone app needs on this machine: Xcode's first-launch setup and the iOS its simulators run; the
        // Android SDK packages (a few GB). Each app's build runs its own first (dependsOn, below), and each does
        // nothing when all of it is there: so they are downloaded the first time a phone app is asked for.
        "setup:ios": task("node tasks/setup.ts ios"),
        "setup:android": task("node tasks/setup.ts android"),
        // The messages a new checkout starts with (db/seed.ts): where there is data already, it is left as it is.
        "setup:data": task("node tasks/seed.ts --fresh"),
        // What runs, stopped (tasks/teardown.ts): every mode's dev server, simulator and emulator, and the
        // workspace's web window. With `--mode agent`, only the agent's.
        stop: task("node tasks/teardown.ts stop"),
        // Setup's opposite: all that stopped, then every mode's simulator and emulator deleted, the local data,
        // .dev/ and the apps' builds removed, the commit hook turned off, the Claude Code plugins uninstalled. With `--mode agent`, only the agent's
        // devices and data. Each part runs alone, and `--dry-run` after any says what would go.
        teardown: task("node tasks/teardown.ts"),
        "teardown:ios": task("node tasks/teardown.ts ios"),
        "teardown:android": task("node tasks/teardown.ts android"),
        "teardown:data": task("node tasks/teardown.ts data"),
        "teardown:hooks": task("node tasks/teardown.ts hooks"),
        "teardown:claude": task("node tasks/teardown.ts claude"),
        // What other projects on this machine may use, which `vp run teardown` leaves: mkcert's CA no longer
        // trusted, and the Android SDK packages taken out. Each only by its own command.
        "teardown:certs": task("node tasks/teardown.ts certs"),
        "teardown:sdk": task("node tasks/teardown.ts sdk"),
        // This mode's local data emptied, migrated and seeded again from db/seed.ts, by Void's `void db seed`
        // (tasks/seed.ts): how to start over. With the mode's dev server stopped.
        seed: task("node tasks/seed.ts"),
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
          dependsOn: ["setup:ios", "generate:ios"],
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
          dependsOn: ["setup:android"],
          cache: {
            // The app's assets are the server's public/ (app/build.gradle.kts).
            input: [
              "native/android/app/src/**",
              "native/android/keeper/src/**",
              "native/android/**/*.gradle.kts",
              "native/android/gradle/**",
              "public/**",
            ],
            output: [
              "native/android/app/build/outputs/apk/debug/app-debug.apk",
              "native/android/keeper/build/outputs/apk/debug/keeper-debug.apk",
            ],
            untrackedEnv: ["JAVA_HOME", "ANDROID_HOME", "ANDROID_SDK_ROOT"],
          },
        },
        // The fast loop: the flows on what this mode runs, no build. Only those a change since their last pass
        // touched run (flowTasks, above). A name runs one flow; --watch runs it again at each save.
        "flows:web": task("node tasks/flows.ts web"),
        "flows:ios": task("node tasks/flows.ts ios"),
        "flows:android": task("node tasks/flows.ts android"),
        // The same flows against the test server (a dev server in test mode), with data of its own, in Chromium and
        // on the tests' own devices: again only those a change touched, and neither server nor device is started
        // when none is.
        "test:web": task("node tasks/web.ts"),
        "test:ios": task("node tasks/ios.ts --test"),
        "test:android": task("node tasks/android.ts --test"),
        ...flowTasks("web"),
        ...flowTasks("ios"),
        ...flowTasks("android"),
        // A video of each flow (or the one named after it) in both phone apps, in .dev/videos/ (tasks/record.ts).
        record: task("node tasks/record.ts"),
        // What CI runs (.github/workflows/check.yml), and the same here: the static check, the routes' tests, the
        // production build, and the flows in a browser, headless, as CI has no screen.
        ci: task("vp check", "vp test run", "vp build", "vp run test:web --headless"),
        // Everything, before a pull request: what CI runs, with its flows in a window, then the flows in both phone
        // apps, which only a Mac runs. One after another, as the test runs share the test server and its data. An
        // argument after a task of several commands reaches only its last, so `--headless` is not given here: each
        // test:<platform> takes it.
        "test:all": task(
          "vp check",
          "vp test run",
          "vp build",
          "vp run test:web",
          "vp run test:ios",
          "vp run test:android",
        ),
      },
    },
  };
});
