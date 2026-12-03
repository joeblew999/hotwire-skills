// One Maestro flow on one platform, as a task of its own: vite.config.ts makes three from each file in flows/
// (flow:web:about, flow:ios:about, flow:android:about), and `vp run flows:*` and `vp run test:*` run them, with
// their server and device. Vite Task keeps
// a flow's pass and replays it, until a file that pass used changes: so a change runs the flows it can break, and no
// others.
//
// The flow itself runs in the command that asked for this task (lib.ts, runFlows), which this task asks: Vite Task
// tracks every process a cached task starts, and a browser does not start under that on Linux. What a pass used is
// what this task read, which Vite Task tracks by itself. So, after the flow has passed, this task reads the files
// the flow was made of:
//   - the files the server answered with while the flow ran, which the server notes (vite.config.ts, flowTrace):
//     the routes the flow asked for and what they import, the browser's code and CSS, files from public/
//   - what every flow hangs on: the tools' and the dependencies' versions, the server's settings, the migrations
//   - the flow's file, and the scripts and flows it runs
//   - for a phone app's flow, the app's own code
// A flow that fails is not kept: it runs again next time.
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { request } from "node:http";
import { dirname, join, relative } from "node:path";
import { fail, flowFile, flowNames, isPlatform, mode, root, taskArgs } from "./lib.ts";
import type { FlowRun } from "./lib.ts";

const [platform, name] = taskArgs;
if (!isPlatform(platform)) {
  fail("Usage: node tasks/flow.ts web | ios | android [flow]");
}
if (!name) {
  // The task that stands for all of a platform's flows: they are what it depends on, and they have passed.
  console.log(`The ${platform} flows pass on the files as they are: ${flowNames().join(", ")}.`);
  process.exit(0);
}
if (!existsSync(flowFile(name))) {
  fail(`No flow ${relative(root, flowFile(name))}.`);
}
const runner = process.env.FLOWS_RUNNER;
if (!runner) {
  const task =
    mode === "test" ? `test:${platform === "web" ? "browser" : platform}` : `flows:${platform}`;
  fail(
    `A flow's task is run by \`vp run ${task} ${name}\`, which has the server, the device and Maestro.`,
  );
}

/** Asks the command that runs the flows (lib.ts, serveFlows) for this one, and waits for it. */
function ask(url: string): Promise<FlowRun> {
  return new Promise((resolve, reject) => {
    const asked = request(url, { method: "POST" }, (response) => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => {
        text += chunk;
      });
      response.on("end", () => {
        if (response.statusCode === 200) {
          // The answer is this app's own (lib.ts, serveFlows).
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion
          resolve(JSON.parse(text) as FlowRun);
        } else {
          reject(new Error(`${url} answered ${response.statusCode}`));
        }
      });
    });
    asked.on("error", reject);
    asked.end();
  });
}

const used = await ask(`${runner}/${platform}/${name}`).catch((error: unknown) =>
  fail(`The flow ${name} was not run: ${String(error)}`),
);
if (used.error) {
  fail(used.error);
}
if (!used.passed) {
  process.exit(1);
}
if (used.worker === 0) {
  // Every flow opens a page, which the server's code renders. Keeping this pass would replay it whatever changes.
  fail(
    `The server noted none of its own code for the flow ${name}: its pass is not kept (vite.config.ts, flowTrace).`,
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
/** The database's migrations, which a server applies when it starts, and the tasks, which run the flow: this one
 * reads only its own code by itself, not that of the command that starts the server, the device and Maestro. */
const migrations = ["db/migrations/**", "tasks/**"];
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
    "native/android/keeper/*.kts",
    "native/android/keeper/src/**",
    "public/configurations/**",
  ],
};
const files = new Set([
  ...used.files,
  ...always,
  ...globSync([...migrations, ...apps[platform]], { cwd: root }),
  ...[...flowFiles(flowFile(name))].map((file) => relative(root, file)),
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
  `The ${platform} flow ${name} passed in ${used.seconds}s, on ${read} files: it runs again when one of them changes.`,
);
