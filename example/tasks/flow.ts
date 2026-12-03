// One Maestro flow, as a task of its own: vite.config.ts makes one from each flow file (flow:web:about,
// flow:ios:tabs…), and `vp run flows:*` and `vp run test:*` run them, with their server and device. Vite Task keeps
// a flow's pass and replays it, until a file that pass used changes: so a change runs the flows it can break, and no
// others.
//
// What a pass used is what this task read, which Vite Task tracks by itself. So, after the flow has passed, this
// task reads the files the flow was made of:
//   - the files the server answered with while the flow ran, which the server notes (vite.config.ts, flowTrace):
//     the routes the flow asked for and what they import, the browser's code and CSS, files from public/
//   - what every flow hangs on: the tools' and the dependencies' versions, the server's settings, the migrations
//   - the flow's file, and the scripts and flows it runs
//   - for a phone app's flow, the app's own code
// A flow that fails is not kept: it runs again next time.
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import {
  answers,
  devUrl,
  fail,
  flowFile,
  flowNames,
  flowOutput,
  isPlatform,
  mode,
  phoneFlow,
  root,
  startTrace,
  stopTrace,
  taskArgs,
  webFlow,
} from "./lib.ts";

const [platform, name] = taskArgs;
if (!isPlatform(platform)) {
  fail("Usage: node tasks/flow.ts web | ios | android [flow]");
}
if (!name) {
  // The task that stands for all of a platform's flows: they are what it depends on, and they have passed.
  console.log(
    `The ${platform} flows pass on the files as they are: ${flowNames(platform).join(", ")}.`,
  );
  process.exit(0);
}
if (!existsSync(flowFile(platform, name))) {
  fail(`No flow ${relative(root, flowFile(platform, name))}.`);
}
const runner = `\`vp run ${mode === "test" ? "test" : "flows"}:${platform === "web" && mode === "test" ? "browser" : platform}\``;
if (!(await answers(devUrl))) {
  fail(`No server at ${devUrl} for the flow ${name}: ${runner} runs it, with its server.`);
}

/** The device the mode's app is on, for a phone app's flow. */
async function device(app: "ios" | "android"): Promise<string> {
  const { bootedSimulator, modeDevices, runningEmulator } = await import("./devices.ts");
  const found =
    app === "ios" ? await bootedSimulator(modeDevices) : await runningEmulator(modeDevices);
  return found ?? fail(`No device runs the ${app} app for the flow ${name}: ${runner} runs it.`);
}

/** Maestro puts its driver on a device before a flow and takes it off after. On the tests' devices, which only the
 * flows use, it stays for the next flow: Maestro installs it only when it is not there. The workspace's devices are
 * left as they were. */
const driver = mode === "development" ? [] : ["--no-reinstall-driver"];
const output = flowOutput(platform, name);
const on = platform === "web" ? undefined : await device(platform);
const turn = await startTrace(devUrl, `${platform}:${name}`);
const startedAt = Date.now();
let passed = false;
let used: Awaited<ReturnType<typeof stopTrace>>;
try {
  passed =
    platform === "web" || on === undefined
      ? await webFlow(devUrl, output, name)
      : await phoneFlow(platform, on, devUrl, output, name, driver);
} finally {
  used = await stopTrace(devUrl, turn);
}
const seconds = Math.round((Date.now() - startedAt) / 1000);
if (!passed) {
  process.exit(1);
}
if (used.worker === 0) {
  // Every flow opens a page, which the server's code renders. Keeping this pass would replay it whatever changes.
  fail(
    `The server at ${devUrl} noted none of its own code for the flow ${name}: its pass is not kept (vite.config.ts, flowTrace).`,
  );
}
if (used.changed.length > 0) {
  // The flow may have seen either version: its pass is of no file as it is now.
  fail(`Changed while the flow ${name} ran, so it runs again: ${used.changed.join(", ")}.`);
}

/** A flow's file and, through it, each file it names: a script (runScript) or another flow (runFlow). */
function flowFiles(file: string, found = new Set<string>()): Set<string> {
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

/** What a flow hangs on whichever pages it opens: the tools' versions (Maestro's among them), the dependencies', the
 * server's settings, with the local values Void reads from .env, when there is one. Named, not searched for, so
 * that making one of them is a change too. */
const always = [
  ".env",
  "mise.toml",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "vite.config.ts",
  "void.config.ts",
];
/** The database's migrations, which a server applies when it starts. */
const migrations = ["db/migrations/**"];
/** The phone apps' own code, as their builds take it (vite.config.ts), and the path configurations they hold. */
const apps = {
  web: [],
  ios: ["native/ios/project.yml", "native/ios/App/**", "public/configurations/**"],
  android: [
    "native/android/*.kts",
    "native/android/gradle.properties",
    "native/android/gradle/**",
    "native/android/app/*.kts",
    "native/android/app/src/**",
    "public/configurations/**",
  ],
};
const files = new Set([
  ...used.files,
  ...always,
  ...globSync([...migrations, ...apps[platform]], { cwd: root }),
  ...[...flowFiles(flowFile(platform, name))].map((file) => relative(root, file)),
]);
let read = 0;
for (const file of files) {
  const path = join(root, file);
  if (existsSync(path) && statSync(path).isFile()) {
    readFileSync(path);
    read++;
  }
}
console.log(
  `The ${platform} flow ${name} passed in ${seconds}s, on ${read} files: it runs again when one of them changes.`,
);
