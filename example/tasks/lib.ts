// What the tasks share: the example's paths and addresses, running commands, the test server and the Maestro flows.
// The tasks are TypeScript that Node runs as it is, through `vp run` (vite.config.ts), and `vp check` checks them.
import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { get } from "node:https";
import { delimiter, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import type { ViteDevServer } from "vite-plus";

export { sleep };

// The Android SDK's emulator and platform-tools (adb), from ANDROID_HOME, which mise sets. `vp run setup:android`
// installs them after mise has put the SDK's folders on PATH, and a PATH made before they existed lacks them: CI's,
// fixed when the job's tools are installed, and a shell's until mise makes their shims.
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
 * and the Maestro flows' screenshots and logs. */
export const devDir = join(root, ".dev");
export const maestroDir = join(devDir, "maestro");
/** The phone apps' identifier, as native/ios/project.yml and native/android/app/build.gradle.kts set it. */
export const appId = "dev.hotwireskills.example";
/** Who runs the app: Vite's mode, given to `vp dev` and to a task as `--mode <name>`. The developer's is
 * "development", the default; an agent working beside them runs "agent". Each has its own dev server and data
 * (vite.config.ts) and its own devices (devices.ts), on the same code. The test runs have "test". */
const modeAt = process.argv.indexOf("--mode");
export const mode = modeAt === -1 ? "development" : (process.argv[modeAt + 1] ?? "development");
/** The arguments after the task's name, without the mode: a flow's name, and flags such as --watch. */
export const taskArgs = process.argv
  .slice(2)
  .filter((_, i, all) => all[i - 1] !== "--mode" && all[i] !== "--mode");
/** Each mode's dev server port, which vite.config.ts sets strictly: a second dev server in a mode fails, rather than
 * moving to the next port, where the apps would not find it. */
export function devPortOf(name: string): number {
  if (name === "agent") {
    return 5174;
  }
  return name === "test" ? 4173 : 5173;
}
export const devPort = devPortOf(mode);
export const devUrl = `https://localhost:${devPort}`;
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
export function output(command: string, args: Array<string>): Promise<string> {
  return new Promise((resolve) => {
    execFile(command, args, { cwd: root, maxBuffer: 16 * 1024 * 1024 }, (error, stdout) => {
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

/** The server the flows are tested against, in the browser and in the apps: a Void dev server in Vite's test mode, on
 * port 4173, with Void's local data in .void/test and always local (vite.config.ts), emptied first. Void migrates it
 * when it starts, gives it its email inbox (the flows read the sign-in code there, tests/otp.js) and its dev auth
 * secret. It watches no files, so it never reloads a page by itself while the flows run. The production build is
 * checked by `vp build`. */
export async function startTestServer(): Promise<{
  port: number;
  url: string;
  close: () => Promise<void>;
}> {
  holdTestLock();
  rmSync(join(root, ".void/test"), { recursive: true, force: true });
  const { createServer } = await import("vite-plus");
  const server = await createServer({
    root,
    mode: "test",
    logLevel: "warn",
    server: { watch: null },
  });
  await server.listen();
  const port = devPortOf("test");
  const url = `https://localhost:${port}`;
  await waitFor(url);
  await buildClient(server);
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

/** The browser's bundle, built before the flows open a page. A dev server builds each module the first time a browser
 * asks for it, so the first flow would wait for all of them: on a slow CI runner, longer than it waits for its first
 * screen (iOS showed a spinner, then "New" not visible). Every module the entry imports, down to the last, is built
 * here first. A stylesheet's own imports are already in it: the files the module graph lists under app.css are the ones
 * Tailwind scans for class names, server code among them, so the walk follows scripts' imports only. */
async function buildClient(server: ViteDevServer): Promise<void> {
  const client = server.environments.client;
  const built = new Set<string>();
  const build = async (url: string): Promise<void> => {
    if (built.has(url)) {
      return;
    }
    built.add(url);
    await client.warmupRequest(url);
    const module = await client.moduleGraph.getModuleByUrl(url);
    if (module && !/\.css($|\?)/.test(module.url)) {
      await Promise.all([...module.importedModules].map((imported) => build(imported.url)));
    }
  };
  await build("/src/main.client.ts");
  console.log(`Built the browser's ${built.size} modules`);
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

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export type Platform = "web" | "ios" | "android";

/** Where a run's logs and screenshots (each flow's `takeScreenshot` steps) go, under .dev/maestro: a test run's in
 * its platform's folder, emptied first, which `vp run docs:sync` copies the screenshots from; the flows against a
 * dev server's in "flows", kept by date. */
export function maestroOutput(platform: Platform | "flows"): string {
  const folder = join(maestroDir, platform);
  if (platform !== "flows") {
    rmSync(folder, { recursive: true, force: true });
  }
  return folder;
}

/** Runs Maestro flows: a folder of them, or files. */
export function maestro(
  args: Array<string>,
  flows: string | Array<string>,
  output: string,
): Promise<boolean> {
  return run("maestro", ["test", ...args, "--test-output-dir", output, ...[flows].flat()]).then(
    () => true,
    () => false,
  );
}

/** What the phone flows are given: the app to launch, and the server as this Mac reaches it (APP_URL), where a
 * flow's script reads what the app can't show, such as the sign-in code (tests/otp.js). */
export const phoneEnv = (url: string) => [
  "-e",
  `APP_ID=${appId}`,
  "-e",
  `APP_URL=${url}`,
  ...inboxEnv(),
];

/** The token of Void's email inbox (/__void/inbox on a dev server), one per project, which Void keeps in
 * .void/dev-trigger-token: the flows read the sign-in code there (tests/otp.js). */
function inboxEnv(): Array<string> {
  const file = join(root, ".void/dev-trigger-token");
  return existsSync(file) ? ["-e", `INBOX_TOKEN=${readFileSync(file, "utf8").trim()}`] : [];
}

/** The phone apps' flows (native/flows/, or one of them by name) on one device, its app against the server at url. */
export function phoneFlows(
  device: string,
  url: string,
  output: string,
  name?: string,
  extra: Array<string> = [],
): Promise<boolean> {
  const flows = join(nativeDir, "flows", name ? `${name}.yaml` : "");
  return maestro([...phoneEnv(url), "--device", device, ...extra], flows, output);
}

/** A phone test run: every flow in native/flows/ on the tests' device. In CI, the flows that failed run once more, on
 * the device `ready` gives back (Android's emulator started again if it went): GitHub's runners can be several times
 * slower than the run before, or lose the emulator, and the same commit passes on the next one. On a Mac nothing runs
 * twice, so a flow that fails now and then shows. */
export async function phoneTest(
  device: string,
  url: string,
  output: string,
  ready: () => Promise<string>,
): Promise<boolean> {
  if (await phoneFlows(device, url, output)) {
    return true;
  }
  if (!process.env.CI) {
    return false;
  }
  // None found failed when Maestro stopped before writing any flow's steps: then all of them.
  const failed = failedFlows(output);
  const again = failed.length > 0 ? failed : [join(nativeDir, "flows")];
  console.log(`Running the flows that failed once more (CI): ${again.join(", ")}`);
  return maestro([...phoneEnv(url), "--device", await ready()], again, output);
}

/** The flows in native/flows/ that didn't pass in the run written to output: Maestro keeps each flow's steps in
 * <output>/<time>/<the flow's name>/commands.json, each with its status. A flow passed when every step says COMPLETED
 * (or SKIPPED): one that failed inside a step, such as a `retry`'s, can leave it and its parent RUNNING, not FAILED.
 * One that never ran fails. */
function failedFlows(output: string): Array<string> {
  const done = (path: string) => {
    const statuses = [
      ...readFileSync(join(output, path), "utf8").matchAll(/"status"\s*:\s*"(\w+)"/g),
    ];
    return (
      statuses.length > 0 &&
      statuses.every(([, status]) => status === "COMPLETED" || status === "SKIPPED")
    );
  };
  const passed = new Set(
    readdirSync(output, { recursive: true, encoding: "utf8" })
      .filter((path) => path.endsWith("commands.json"))
      .filter(done)
      .map((path) => path.split(/[\\/]/).at(-2)),
  );
  const flowsDir = join(nativeDir, "flows");
  return readdirSync(flowsDir)
    .filter((file) => file.endsWith(".yaml"))
    .filter((file) => {
      const name = /^name:\s*(.+)$/m.exec(readFileSync(join(flowsDir, file), "utf8"))?.[1].trim();
      return !name || !passed.has(name);
    })
    .map((file) => join(flowsDir, file));
}

/** The web app's flows (tests/, or one of them by name) in Chromium, headless, against a server. */
export function webFlows(
  url: string,
  output: string,
  name?: string,
  extra: Array<string> = [],
): Promise<boolean> {
  const flows = join(root, "tests", name ? `${name}.yaml` : "");
  return maestro(
    ["--platform", "web", "--headless", "-e", `APP_URL=${url}`, ...inboxEnv(), ...extra],
    flows,
    output,
  );
}
