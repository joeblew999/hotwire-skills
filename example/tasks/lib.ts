// What the tasks share: the example's paths and addresses, running commands, the test server and the Maestro flows.
// The tasks are TypeScript that Node runs as it is, through `vp run` (vite.config.ts), and `vp check` checks them.
import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { get, request } from "node:https";
import { basename, delimiter, dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import type { Phone, startReader } from "./reader.ts";

export { sleep };

// The Android SDK's emulator and platform-tools (adb), from ANDROID_HOME, which mise sets. `vp run setup:android`
// installs them after mise has put the SDK's folders on PATH, so a shell opened before then lacks them.
const androidHome = process.env.ANDROID_HOME;
if (androidHome) {
  process.env.PATH = [
    join(androidHome, "emulator"),
    join(androidHome, "platform-tools"),
    process.env.PATH,
  ].join(delimiter);
}

export const root = fileURLToPath(new URL("..", import.meta.url));
export const nativeDir = join(root, "native");
/** What the tasks and the dev server make, kept out of git: the dev certificate, the web window's browser profile,
 * the Maestro flows' screenshots and logs, and the flows' videos. */
export const devDir = join(root, ".dev");
export const maestroDir = join(devDir, "maestro");
/** The phone apps' identifier, as native/ios/project.yml and native/android/app/build.gradle.kts set it. */
export const appId = "dev.hotwireskills.example";
/** Who runs the app: Vite's mode, given to `vp dev` and to a task as `--mode <name>`. The developer's is
 * "development", the default; an agent working beside them runs "agent". Each has its own dev server and data
 * (vite.config.ts) and its own devices (devices.ts), on the same code. The test runs have "test". A flow's own task
 * (flow.ts) is given it as FLOWS_MODE instead: Vite Task passes arguments to the task it was asked for, not to the
 * tasks that one depends on, and keeps a pass for each value of a variable (runFlows). */
const modeAt = process.argv.indexOf("--mode");
export const mode =
  modeAt === -1
    ? (process.env.FLOWS_MODE ?? "development")
    : (process.argv[modeAt + 1] ?? "development");
/** The arguments after the task's name, without the mode: a flow's name, and flags such as --watch. */
export const taskArgs = process.argv
  .slice(2)
  .filter((_, i, all) => all[i - 1] !== "--mode" && all[i] !== "--mode");
/** Every flow, whatever changed: `--no-cache` after the task's name (`vp run flows:web --no-cache`). Vite Task's own
 * `--no-cache` before the name covers only that run, and the flows run in a second one (runFlows): there it reaches
 * none of them, and every flow whose pass still stands is replayed. So the task passes it on. */
export const noCache = taskArgs.includes("--no-cache");
/** Each mode's dev server port, which vite.config.ts sets strictly: a second dev server in a mode fails, rather than
 * moving to the next port, where the apps would not find it. */
export function devPortOf(name: string): number {
  if (name === "agent") {
    return 5174;
  }
  return name === "test" ? 4173 : 5173;
}
/** Each mode's own name for this Mac, under .localhost: browsers, this Mac and so the iOS simulator answer such a
 * name with the machine itself, with no DNS record and no hosts file, and an Android emulator is given the port
 * (devices.ts, reachMac). A name of its own gives each mode its own cookies and passkeys, which a port does not: to
 * a browser, localhost is one site on every port. The browser and both phone apps open the same address. */
export function devHostOf(name: string): string {
  return name === "agent" || name === "test" ? `${name}.hotwire.localhost` : "hotwire.localhost";
}
export const devUrlOf = (name: string) => `https://${devHostOf(name)}:${devPortOf(name)}`;
export const devUrl = devUrlOf(mode);
/** The modes that have a server of their own: the certificate is for all their names (vite.config.ts). */
export const modes = ["development", "agent", "test"];
/** How to start this mode's dev server, and run one of its tasks, for messages. */
export const startDev =
  mode === "development" ? "`vp run workspace`, or `vp dev`" : `\`vp dev --mode ${mode}\``;
export const taskCommand = (task: string) =>
  `\`vp run ${task}${mode === "development" ? "" : ` --mode ${mode}`}\``;

/** Runs a command, its output on this terminal (or none, quiet); rejects if it fails. */
export function run(
  command: string,
  args: Array<string>,
  options: { cwd?: string; env?: NodeJS.ProcessEnv; quiet?: boolean } = {},
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? root,
      env: options.env ?? process.env,
      stdio: options.quiet ? "ignore" : "inherit",
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} ${args.join(" ")} failed (${code})`));
      }
    });
  });
}

/** A command's output, trimmed; "" when it fails. */
export function output(
  command: string,
  args: Array<string>,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  return new Promise((resolve) => {
    execFile(command, args, { cwd: root, env, maxBuffer: 16 * 1024 * 1024 }, (error, stdout) => {
      resolve(error ? "" : stdout.trim());
    });
  });
}

/** mkcert's CA, which signs the dev server's certificate (vite.config.ts makes it). */
export async function devCa(): Promise<string> {
  return join(await output("mkcert", ["-CAROOT"]), "rootCA.pem");
}

/** Whether a server answers, its certificate checked against mkcert's CA. */
export async function answers(url: string): Promise<boolean> {
  const caFile = await devCa();
  const ca = existsSync(caFile) ? readFileSync(caFile) : undefined;
  return new Promise((resolve) => {
    const request = get(url, { ca, timeout: 3000 }, (response) => {
      response.resume();
      resolve((response.statusCode ?? 500) < 500);
    });
    request.on("error", () => resolve(false));
    request.on("timeout", () => {
      request.destroy();
      resolve(false);
    });
  });
}

export async function waitFor(url: string, seconds = 60): Promise<void> {
  for (let tries = 0; tries < seconds * 2; tries++) {
    if (await answers(url)) {
      return;
    }
    await sleep(500);
  }
  throw new Error(`${url} did not answer in ${seconds}s`);
}

export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** The Claude Code settings this project commits: the marketplaces of the stack's plugins, each kept current by its
 * `autoUpdate`, and the plugins it turns on. A project's settings only name them: Claude Code downloads none until
 * it is installed on the machine, which `vp run setup:claude` does (setup.ts). */
export const claudeSettingsFile = join(root, ".claude", "settings.json");

type ClaudeSettings = {
  extraKnownMarketplaces: Record<
    string,
    { source: { source: "github"; repo: string } | { source: "git"; url: string } }
  >;
  enabledPlugins: Record<string, boolean>;
};

export function claudeSettings(): ClaudeSettings {
  // The file is this project's own, and Claude Code checks its shape.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return JSON.parse(readFileSync(claudeSettingsFile, "utf8")) as ClaudeSettings;
}

/** What `claude plugin <command> --json` lists, as JSON: [] without Claude Code. */
export async function claudeListed<Item>(command: Array<string>): Promise<Array<Item>> {
  // Claude Code's own answer (https://code.claude.com/docs/en/plugins/cli-reference.md).
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return JSON.parse(
    (await output("claude", ["plugin", ...command, "--json"])) || "[]",
  ) as Array<Item>;
}

/** The plugins Claude Code has installed for this folder (its project scope). */
export async function claudePluginsHere(): Promise<Array<string>> {
  const listed = await claudeListed<{ id: string; scope: string; projectPath?: string }>(["list"]);
  return listed
    .filter((plugin) => plugin.scope === "project" && plugin.projectPath === resolve(root))
    .map((plugin) => plugin.id);
}

/** Claude Code writes .claude/settings.json as it installs a plugin for a project or removes one (it reorders the
 * file, or takes the plugin out). The file names every plugin already, and is committed: it is put back as it was. */
export async function keepingClaudeSettings(work: () => Promise<void>): Promise<void> {
  const committed = readFileSync(claudeSettingsFile, "utf8");
  try {
    await work();
  } finally {
    writeFileSync(claudeSettingsFile, committed);
  }
}

/** Where Void's database commands act: the folder its plugin recorded last (.void/local-d1.json), or .void. */
function recordedData(): string {
  const record = join(root, ".void/local-d1.json");
  if (!existsSync(record)) {
    return resolve(root, ".void");
  }
  const state: unknown = JSON.parse(readFileSync(record, "utf8"));
  const folder =
    typeof state === "object" && state !== null && "persistRoot" in state ? state.persistRoot : "";
  return typeof folder === "string" && folder ? resolve(folder) : "";
}

/** A mode's local data emptied, migrated and seeded from db/seed.ts, by Void's own `void db seed`: what
 * `vp run seed` does for a dev server's data (seed.ts), and each test run for its own (startTestServer).
 *
 * Void's database commands act on one local database, the one its plugin recorded last: it writes that record as
 * vite.config.ts is read, for the mode it is read in (persistTo), and every `vp` command reads the config. With no
 * record the commands take .void, the developer's data. So this reads the config in the mode asked for, checks the
 * record, and only then runs the command, which reads the record a moment later: Void has no option to name the
 * folder, so a `vp` command of another mode starting in that moment is the one thing that could still turn it.
 * Void replaces the database's file, so no server of that mode may be running. */
export async function seedData(name: string): Promise<void> {
  const { loadConfigFromFile } = await import("vite-plus");
  await loadConfigFromFile({ command: "serve", mode: name }, join(root, "vite.config.ts"));
  const own = resolve(root, name === "development" ? ".void" : `.void/${name}`);
  const recorded = recordedData();
  if (recorded !== own) {
    fail(
      `Void's database commands are set for ${recorded || "no folder"}, not for ${own}: nothing was changed. Run this again.`,
    );
  }
  await run(join(root, "node_modules/.bin/void"), ["db", "seed", "--yes"]);
}

/** The server the flows are tested against, in the browser and in the apps: a Void dev server in Vite's test mode, on
 * port 4173, with Void's local data in .void/test and always local (vite.config.ts), emptied and seeded first
 * (db/seed.ts): every test run starts from the same data. Void gives the server its email inbox (the flows read the
 * sign-in code there, flows/otp.js) and its dev auth secret. It watches no files, so it never reloads a page by itself while the flows run. The production build is
 * checked by `vp build`. */
export async function startTestServer(): Promise<{
  port: number;
  url: string;
  close: () => Promise<void>;
}> {
  holdTestLock();
  rmSync(join(root, ".void/test"), { recursive: true, force: true });
  await seedData("test");
  const { createServer } = await import("vite-plus");
  const server = await createServer({
    root,
    mode: "test",
    logLevel: "warn",
    server: { watch: null },
  });
  await server.listen();
  const port = devPortOf("test");
  const url = devUrlOf("test");
  await waitFor(url);
  console.log(`Serving the app in test mode at ${url}`);
  return {
    port,
    url,
    close: async () => {
      await server.close();
      rmSync(testLock, { force: true });
    },
  };
}

/** One test run at a time: they all serve on port 4173 and keep their data in .void/test. A second one stops here
 * rather than breaking the first one's; the lock names the run that holds it, and goes with it. */
const testLock = join(devDir, "test-run.pid");
function holdTestLock(): void {
  mkdirSync(devDir, { recursive: true });
  try {
    writeFileSync(testLock, String(process.pid), { flag: "wx" });
  } catch {
    const holder = Number(readFileSync(testLock, "utf8"));
    if (isRunning(holder)) {
      fail(
        `Another test run (process ${holder}) is running: they share the test server. Run this after it.`,
      );
    }
    writeFileSync(testLock, String(process.pid));
  }
  process.once("exit", () => {
    if (existsSync(testLock) && readFileSync(testLock, "utf8") === String(process.pid)) {
      rmSync(testLock, { force: true });
    }
  });
}

/** Whether a test run is going: it holds the tests' devices, which an agent's dev server shares. */
export function testRunning(): boolean {
  return existsSync(testLock) && isRunning(Number(readFileSync(testLock, "utf8")));
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export type Platform = "web" | "ios" | "android";
export const isPlatform = (name: string | undefined): name is Platform =>
  name === "web" || name === "ios" || name === "android";

/** The Maestro flows (flows/): each is written once, and runs in a browser and in both phone apps, as the pages
 * are the same HTML in all three. What a flow shares with others is in flows/parts/. */
export const flowsDir = join(root, "flows");
export const flowFile = (name: string) => join(flowsDir, `${name}.yaml`);

/** A flow's file and, through it, each file it names: a script (runScript) or another flow (runFlow). */
export function flowFiles(file: string, found = new Set<string>()): Set<string> {
  if (found.has(file) || !existsSync(file)) {
    return found;
  }
  found.add(file);
  if (file.endsWith(".yaml")) {
    for (const [, named] of readFileSync(file, "utf8").matchAll(
      /:\s*([\w./-]+\.(?:js|yaml))\s*$/gm,
    )) {
      flowFiles(join(dirname(file), named), found);
    }
  }
  return found;
}
/** Each flow's name: its file's, without the extension. */
export function flowNames(): Array<string> {
  return readdirSync(flowsDir)
    .filter((file) => file.endsWith(".yaml"))
    .map((file) => basename(file, ".yaml"))
    .sort();
}

/** Where a flow's run leaves its logs and screenshots (its `takeScreenshot` steps), from the app's folder: against
 * the test server in .dev/maestro/<platform>/<flow>, where the guide's screenshots are taken from; against a dev
 * server in .dev/maestro/flows/<mode>/<platform>/<flow>. Vite Task keeps that folder with the flow's pass, and puts
 * it back when it replays that pass (vite.config.ts): each mode's pass its own folder, and no other's. */
export function flowFolder(platform: Platform, name: string, on = mode): string {
  return on === "test"
    ? join(".dev/maestro", platform, name)
    : join(".dev/maestro/flows", on, platform, name);
}

/** A flow's folder, emptied for its run. */
export function flowOutput(platform: Platform, name: string, on = mode): string {
  const folder = join(root, flowFolder(platform, name, on));
  rmSync(folder, { recursive: true, force: true });
  return folder;
}

/** A test run's folders of flows that are gone, removed: their screenshots are no longer the app's. */
export function pruneFlowOutput(platform: Platform): void {
  const folder = join(maestroDir, platform);
  const names = flowNames();
  for (const kept of existsSync(folder) ? readdirSync(folder) : []) {
    if (!names.includes(kept)) {
      rmSync(join(folder, kept), { recursive: true, force: true });
    }
  }
}

/** Runs one Maestro flow file, from its output folder: watching a flow (--continuous), Maestro leaves the flow's
 * screenshots in the folder it runs in, which is then not the app's. */
export function maestro(args: Array<string>, flow: string, output: string): Promise<boolean> {
  mkdirSync(output, { recursive: true });
  return run("maestro", ["test", ...args, "--test-output-dir", output, flow], { cwd: output }).then(
    () => true,
    () => false,
  );
}

/** What a flow is given: what it opens (APP: in a browser the server's address, on a phone the app's id), and the
 * server as this Mac reaches it (APP_URL), where a flow's script sends a message as another browser would, or reads
 * what the app can't show, such as the sign-in code (flows/otp.js). */
const flowEnv = (app: string, url: string) => [
  "-e",
  `APP=${app}`,
  "-e",
  `APP_URL=${url}`,
  ...inboxEnv(url),
];
export const phoneEnv = (url: string) => flowEnv(appId, url);

/** The token of Void's email inbox (/__void/inbox), which only a dev server has: one per project, which Void keeps
 * in .void/dev-trigger-token. The flows read a code there (flows/otp.js). A deployed app has no inbox: its token is
 * empty, and no flow that reads a code runs against it (flows.ts). */
function inboxEnv(url: string): Array<string> {
  const file = join(root, ".void/dev-trigger-token");
  const dev = new URL(url).hostname.endsWith(".localhost") && existsSync(file);
  return ["-e", `INBOX_TOKEN=${dev ? readFileSync(file, "utf8").trim() : ""}`];
}

/** One flow in a phone app, on one device, its app against the server at url. */
export function phoneFlow(
  platform: "ios" | "android",
  device: string,
  url: string,
  output: string,
  name: string,
  extra: Array<string> = [],
): Promise<boolean> {
  return withReader({ platform, id: device }, (reader) =>
    maestro([...phoneEnv(url), "--device", device, ...reader, ...extra], flowFile(name), output),
  );
}

/** Runs a flow with its device's fingerprint reader beside it, which the flow touches for a passkey
 * (flows/touch.js, READER): the browser's own, or the phone's (tasks/reader.ts). Loaded here, by an address the dev
 * server's config does not follow: vite.config.ts imports this file, and a dev server restarts for a change to
 * anything its config imports. */
export async function withReader(
  phone: Phone | undefined,
  flow: (reader: Array<string>) => Promise<boolean>,
): Promise<boolean> {
  const loaded: unknown = await import(new URL("./reader.ts", import.meta.url).href);
  if (!isReader(loaded)) {
    throw new Error("tasks/reader.ts has no startReader.");
  }
  const reader = await loaded.startReader(phone);
  try {
    return await flow(["-e", `READER=${reader.url}`]);
  } finally {
    await reader.close();
  }
}

function isReader(loaded: unknown): loaded is { startReader: typeof startReader } {
  return typeof loaded === "object" && loaded !== null && "startReader" in loaded;
}

/** Whether this run is headless: `--headless` after the task's name, in any mode. Every run shows by default, to
 * watch: the browser flows in a Chrome window, the apps on a simulator in Device Hub and an emulator in its window
 * (devices.ts). Headless, Chromium has no window, the emulator none, and Device Hub is not opened (it lists any
 * simulator that runs once it is open). `vp run ci` passes it, as CI has no screen; an agent passes it, so its runs
 * take no window and no focus on the developer's screen, unless the developer wants to watch. */
export const headless = taskArgs.includes("--headless");

/** One flow in Chromium against a server, with a window unless the run is headless. Maestro's command line runs a
 * flow in a browser when its
 * header has `url`, and on a phone when it has not (`maestro.cli.util.FileUtils.isWebFlow`): one file cannot say
 * both. So the flows' header is the apps' (`appId: \${APP}`), and a browser gets the flow through a file that has
 * `url` and runs it, made here. */
export async function webFlow(
  url: string,
  output: string,
  name: string,
  extra: Array<string> = [],
): Promise<boolean> {
  const file = join(devDir, "flows-web", `${name}.yaml`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `url: \${APP}\n---\n- runFlow:\n    file: ${flowFile(name)}\n`);
  return withReader(undefined, (reader) =>
    maestro(
      [
        "--platform",
        "web",
        ...(headless ? ["--headless"] : []),
        ...flowEnv(url, url),
        ...reader,
        ...extra,
      ],
      file,
      output,
    ),
  );
}

/** A flow's own task, or the one that stands for all of a platform's (vite.config.ts makes them from the flow files). */
const flowTask = (platform: Platform, name?: string) =>
  name ? `flow:${platform}:${name}` : `flow:${platform}`;

/** Runs a platform's flows, or the one named, against a mode's server: each as its own task, which Vite Task runs
 * only if a file its last pass used has changed since, and otherwise replays (flow.ts). One at a time, as they
 * share the server and the device; the run stops at the first flow that fails, and the next run starts from it.
 *
 * Maestro runs here, in the command the developer ran, and a flow's task asks for it (serveFlows): Vite Task tracks
 * every process a cached task starts, and on Linux Chrome does not start under that. */
export async function runFlows(
  platform: Platform,
  name: string | undefined,
  on = mode,
): Promise<boolean> {
  const runner = await serveFlows(on);
  try {
    const flags = ["--concurrency-limit", "1", ...(noCache ? ["--no-cache"] : [])];
    await run("vp", ["run", ...flags, flowTask(platform, name)], {
      env: { ...process.env, FLOWS_MODE: on, FLOWS_RUNNER: runner.url },
    });
    return true;
  } catch {
    return false;
  } finally {
    runner.close();
  }
}

/** What a flow's run gives its task: whether it passed, and what the server noted (stopTrace). */
export type FlowRun = {
  passed: boolean;
  seconds: number;
  files: Array<string>;
  changed: Array<string>;
  worker: number;
  error?: string;
};

/** One flow against a mode's server, on that mode's device, while the server notes the files it answers with. */
async function runFlow(platform: Platform, name: string, on: string): Promise<FlowRun> {
  const url = devUrlOf(on);
  if (!(await answers(url))) {
    throw new Error(`No server at ${url} for the flow ${name}.`);
  }
  let device: string | undefined;
  if (platform !== "web") {
    const { bootedSimulator, runningEmulator } = await import("./devices.ts");
    device = platform === "ios" ? await bootedSimulator(on) : await runningEmulator(on);
    if (!device) {
      throw new Error(`No device runs the ${platform} app for the flow ${name}.`);
    }
  }
  const output = flowOutput(platform, name, on);
  const turn = await startTrace(url, `${platform}:${name}`);
  const startedAt = Date.now();
  const passed =
    platform === "web" || device === undefined
      ? await webFlow(url, output, name)
      : await phoneFlow(platform, device, url, output, name);
  const seconds = Math.round((Date.now() - startedAt) / 1000);
  // Ends the turn; what it gives counts only for a flow that passed.
  return { passed, seconds, ...(await stopTrace(url, turn)) };
}

/** Runs flows for their tasks, which ask over this Mac's own address: POST <url>/<platform>/<flow>, answered with
 * the flow's FlowRun. The address holds a secret, and a page in a browser, which says where it is from, is refused. */
async function serveFlows(on: string): Promise<{ url: string; close: () => void }> {
  const secret = randomUUID();
  const server = createServer((asked, response) => {
    const answer = (status: number, body: unknown) => {
      response.statusCode = status;
      response.setHeader("Content-Type", "application/json");
      response.end(JSON.stringify(body));
    };
    const [given, platform, name] = (asked.url ?? "/").split("/").filter(Boolean);
    if (
      asked.method !== "POST" ||
      given !== secret ||
      asked.headers.origin !== undefined ||
      asked.headers["sec-fetch-site"] !== undefined ||
      !isPlatform(platform) ||
      name === undefined ||
      !flowNames().includes(name)
    ) {
      answer(404, {});
      return;
    }
    runFlow(platform, name, on).then(
      (result) => answer(200, result),
      (error: unknown) =>
        answer(200, {
          passed: false,
          seconds: 0,
          files: [],
          changed: [],
          worker: 0,
          error: error instanceof Error ? error.message : String(error),
        }),
    );
  });
  // A flow takes as long as it takes.
  server.requestTimeout = 0;
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : 0;
  return {
    url: `http://127.0.0.1:${port}/${secret}`,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

type Plan = { plan: Record<string, { steps: Array<{ cache: { status: string } }> }> };
const isPlan = (value: unknown): value is Plan =>
  typeof value === "object" && value !== null && "plan" in value;

/** Whether Vite Task would replay every one of those flows, so that there is no server or device to start: what
 * `vp run --dry-run --json` says of each flow's task. */
export async function flowsKept(
  platform: Platform,
  name: string | undefined,
  on = mode,
): Promise<boolean> {
  if (noCache) {
    return false;
  }
  const answer = await output("vp", ["run", "--dry-run", "--json", flowTask(platform, name)], {
    ...process.env,
    FLOWS_MODE: on,
  });
  const plan: unknown = JSON.parse(answer || "{}");
  if (!isPlan(plan)) {
    return false;
  }
  const flows = Object.entries(plan.plan).filter(([task]) => task.startsWith(`flow:${platform}:`));
  return (
    flows.length > 0 &&
    flows.every(([, task]) => task.steps.every((step) => step.cache.status === "hit"))
  );
}

/** Asks a dev server of this app's (vite.config.ts, flowTrace), which answers in JSON; its certificate is mkcert's.
 * An answer that stays open (a flow's turn) is taken at its first line, and its connection kept. */
async function ask(
  method: "POST" | "DELETE",
  url: string,
  open = false,
): Promise<{ status: number; body: unknown }> {
  const caFile = await devCa();
  const ca = existsSync(caFile) ? readFileSync(caFile) : undefined;
  return new Promise((resolve, reject) => {
    // A connection of its own: it closes with the answer, and with this task.
    const asked = request(url, { method, ca, agent: false }, (response) => {
      let text = "";
      const answered = () => {
        let body: unknown;
        try {
          body = JSON.parse(text);
        } catch {
          body = undefined;
        }
        resolve({ status: response.statusCode ?? 500, body });
      };
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => {
        text += chunk;
        if (open && text.includes("\n")) {
          answered();
        }
      });
      response.on("end", answered);
      // The server gone while the answer was open: the flow's own end says so (stopTrace).
      response.on("error", answered);
    });
    asked.on("error", reject);
    asked.end();
  });
}

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;
const strings = (value: unknown): Array<string> =>
  Array.isArray(value) ? value.filter((item) => typeof item === "string") : [];

/** Has the server note the files it answers with from now on, for one flow at a time: another flow's turn is waited
 * for. Gives the turn's id. The turn is this task's while it runs: the server keeps the answer open, and gives the
 * turn up when the task is gone. */
async function startTrace(url: string, flow: string): Promise<string> {
  const address = `${url}/__hotwire/flows?name=${encodeURIComponent(flow)}`;
  for (let tries = 0; tries < 900; tries++) {
    const { status, body } = await ask("POST", address, true);
    if (status === 200 && isObject(body) && "id" in body && typeof body.id === "string") {
      return body.id;
    }
    if (status !== 409) {
      throw new Error(
        `${url} does not note the files a flow uses (${status}): is it this app's dev server?`,
      );
    }
    if (tries === 0 && isObject(body) && "holder" in body) {
      console.log(`Waiting for the flow ${String(body.holder)}, which runs on ${url} now`);
    }
    await sleep(1000);
  }
  throw new Error(`Another flow has held ${url} for 15 minutes.`);
}

/** What the server answered with since startTrace: the project's files, from its root, those among them that
 * changed in that time, and how many the Worker loaded. */
async function stopTrace(
  url: string,
  id: string,
): Promise<{ files: Array<string>; changed: Array<string>; worker: number }> {
  const { status, body } = await ask("DELETE", `${url}/__hotwire/flows/${id}`);
  if (status !== 200 || !isObject(body) || !("files" in body) || !("changed" in body)) {
    throw new Error(
      `${url} lost the files this flow used (${status}): was it restarted while the flow ran?`,
    );
  }
  return {
    files: strings(body.files),
    changed: strings(body.changed),
    worker: "worker" in body && typeof body.worker === "number" ? body.worker : 0,
  };
}
