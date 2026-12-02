// The guide's pictures and videos of the app (docs/11-flows.md): made by the flows, kept out of git, and served from
// the repository's "docs-media" release, which GitHub shows in the guide's pages.
//   vp run docs:sync      every test (test:all), then each flow's screenshots (its takeScreenshot steps) in
//                         .dev/docs-media/, as <shot>-<platform>.png
//   vp run docs:videos    each phone flow recorded on the tests' devices, against the test server, and rendered by
//                         Maestro on this Mac, in .dev/docs-media/ as <flow>-<platform>.mp4. Maestro 2.13 records no
//                         web flow ("'record' command does not support web flows yet"), so the web app has none
//   vp run docs:publish   both, then uploaded to the release, each file replacing the one of its name (--clobber), and
//                         the release's files that are no longer made deleted
//   vp run docs:check     every file the guide links is on the release, and every file on it is linked (CI runs it)
import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { installAndroid, emulatorUrl } from "./android.ts";
import { emulator, shutdownSimulator, simulator, stopEmulator } from "./devices.ts";
import { installIos } from "./ios.ts";
import {
  devDir,
  fail,
  maestroDir,
  nativeDir,
  phoneEnv,
  root,
  run,
  startTestServer,
  taskArgs,
} from "./lib.ts";
import type { Platform } from "./lib.ts";

const docsDir = join(root, "../docs");
const mediaDir = join(devDir, "docs-media");
const release = "docs-media";
const platforms: Array<Platform> = ["web", "ios", "android"];

/** gh's output; rejects with what gh said when it fails. */
function gh(args: Array<string>): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("gh", args, { cwd: root }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(`gh ${args.join(" ")}: ${stderr.trim() || error.message}`));
      } else {
        resolve(stdout.trim());
      }
    });
  });
}

async function releaseFiles(): Promise<Array<string>> {
  const names = await gh([
    "release",
    "view",
    release,
    "--json",
    "assets",
    "--jq",
    ".assets[].name",
  ]);
  return names === "" ? [] : names.split("\n");
}

/** The screenshots of a platform's last test run: in .dev/maestro/<platform>/<date>/<flow>/takeScreenshot/. */
function lastScreenshots(platform: Platform): Array<string> {
  const folder = join(maestroDir, platform);
  if (!existsSync(folder)) {
    return [];
  }
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((file) => file.includes("takeScreenshot/") && file.endsWith(".png"))
    .map((file) => join(folder, file));
}

function sync(): void {
  mkdirSync(mediaDir, { recursive: true });
  for (const file of readdirSync(mediaDir).filter((name) => name.endsWith(".png"))) {
    rmSync(join(mediaDir, file));
  }
  for (const platform of platforms) {
    const shots = lastScreenshots(platform);
    if (shots.length === 0) {
      fail(`No screenshots from the ${platform} test run: \`vp run docs:sync\` runs it first.`);
    }
    for (const shot of shots) {
      copyFileSync(shot, join(mediaDir, `${basename(shot, ".png")}-${platform}.png`));
    }
    console.log(`${shots.length} ${platform} screenshots in .dev/docs-media/`);
  }
}

/** A folder's flows, or the one of that name. */
const flowsIn = (folder: string, name?: string) =>
  readdirSync(folder).filter(
    (file) => file.endsWith(".yaml") && (!name || file === `${name}.yaml`),
  );

/** Records flows (a folder's, or one by name) on a device, as <flow>-<platform>.mp4. Maestro runs in a folder of its
 * own, where the flows' takeScreenshot steps leave their files. */
async function record(
  platform: Platform,
  folder: string,
  device: Array<string>,
  env: Array<string>,
  name?: string,
): Promise<void> {
  const work = join(devDir, "record");
  mkdirSync(work, { recursive: true });
  mkdirSync(mediaDir, { recursive: true });
  for (const flow of flowsIn(folder, name)) {
    const video = join(mediaDir, `${basename(flow, ".yaml")}-${platform}.mp4`);
    await run("maestro", [...device, "record", ...env, join(folder, flow), video], {
      cwd: work,
    });
    console.log(`Recorded ${video}`);
  }
}

async function videos(name?: string): Promise<void> {
  const phoneFlows = join(nativeDir, "flows");
  if (flowsIn(phoneFlows, name).length === 0) {
    fail(`No phone flow ${name ?? ""} in native/flows/ to record.`);
  }
  const server = await startTestServer();
  try {
    const udid = await simulator("test");
    try {
      await installIos(udid, server.url);
      await record("ios", phoneFlows, ["--device", udid], phoneEnv(server.url), name);
    } finally {
      await shutdownSimulator(udid);
    }
    const serial = await emulator("test");
    try {
      await installAndroid(serial, emulatorUrl(server.port));
      await record("android", phoneFlows, ["--device", serial], phoneEnv(server.url), name);
    } finally {
      await stopEmulator(serial);
    }
  } finally {
    await server.close();
  }
}

async function publish(): Promise<void> {
  const files = existsSync(mediaDir)
    ? readdirSync(mediaDir).filter((file) => !file.startsWith("."))
    : [];
  if (files.length === 0) {
    fail("Nothing in .dev/docs-media/: `vp run docs:publish` makes it first.");
  }
  try {
    await gh(["release", "view", release]);
  } catch {
    // A prerelease, so that the repository's latest release stays its own.
    await gh([
      "release",
      "create",
      release,
      "--prerelease",
      "--title",
      "The guide's screenshots and videos",
      "--notes",
      "Made by the Maestro flows (`vp run docs:publish` in example/), and shown in docs/11-flows.md. Replaced on each publish.",
    ]);
  }
  await gh([
    "release",
    "upload",
    release,
    ...files.map((file) => join(mediaDir, file)),
    "--clobber",
  ]);
  for (const stale of (await releaseFiles()).filter((file) => !files.includes(file))) {
    await gh(["release", "delete-asset", release, stale, "--yes"]);
  }
  console.log(`${files.length} files on the ${release} release`);
}

async function check(): Promise<void> {
  const pages = readdirSync(docsDir).filter((file) => file.endsWith(".md"));
  const linked = new Set(
    pages.flatMap((page) =>
      [
        ...readFileSync(join(docsDir, page), "utf8").matchAll(
          /releases\/download\/docs-media\/([\w.-]+)/g,
        ),
      ].map(([, file]) => file),
    ),
  );
  const kept = await releaseFiles().catch((error: unknown) =>
    fail(
      `Could not list the ${release} release (${String(error)}): \`vp run docs:publish\` makes it.`,
    ),
  );
  // A file on the release that this guide doesn't link is only a warning: there is one release for every branch, so a
  // pull request's new screenshots are there before its page reaches main, and every other branch sees them unlinked
  // until then. The next `docs:publish` removes what nothing makes.
  const unlinked = kept.filter((file) => !linked.has(file));
  if (unlinked.length > 0) {
    console.warn(
      `On the ${release} release but linked nowhere in this guide (another branch's, or left over):\n${unlinked.join("\n")}`,
    );
  }
  const missing = [...linked].filter((file) => !kept.includes(file));
  if (missing.length > 0) {
    fail(
      missing
        .map(
          (file) =>
            `${file} is linked in the guide but not on the release: run \`vp run docs:publish\`.`,
        )
        .join("\n"),
    );
  }
  console.log(`The guide links ${linked.size} files, all on the ${release} release.`);
}

const [command, name] = taskArgs;
if (!existsSync(docsDir)) {
  fail(`No guide at ${docsDir}: these tasks are the hotwire-skills repository's.`);
}
if (command === "sync") {
  sync();
} else if (command === "videos") {
  await videos(name);
} else if (command === "publish") {
  await publish();
} else if (command === "check") {
  await check();
} else {
  fail("Usage: node tasks/docs.ts sync | videos [flow] | publish | check");
}
