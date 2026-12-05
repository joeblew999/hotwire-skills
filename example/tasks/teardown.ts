// `vp run stop`: what runs, stopped: the dev servers, the simulators, the emulators and the workspace's web window.
// `vp run teardown`: all that stopped, then what the tasks made on this machine, removed. Part by part:
//   vp run teardown:ios       every mode's simulator, deleted
//   vp run teardown:android   every mode's emulator, deleted with the apps and the passkeys in it
//   vp run teardown:data      every mode's local data (.void/), what the tasks made (.dev/) and the apps' builds
//   vp run teardown:hooks     the commit hook turned off
//   vp run teardown:claude    the stack's Claude Code plugins, uninstalled from this folder
// Two more are this machine's, which other projects on it may use. `vp run teardown` leaves them and says so, and
// each goes only by its own command:
//   vp run teardown:certs     mkcert's CA no longer trusted by this machine
//   vp run teardown:sdk       the Android SDK packages (a few GB)
// The devices are found by their names, a mode's own (devices.ts, deviceOf), so nothing else on the machine is
// touched. With `--mode agent` (or `test`) only that mode's own stops and goes: an agent, which adds its mode to
// every task, never removes the developer's. With `--dry-run` after any of them, it says what would stop and go, and
// changes nothing. What is removed is made again by the task that next needs it, and the rest by `vp run setup`.
import { existsSync, realpathSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  androidPackages,
  deleteEmulator,
  deleteSimulator,
  deviceOf,
  stopEmulator,
  stopSimulator,
} from "./devices.ts";
import {
  answers,
  claudePluginsHere,
  claudeSettings,
  devPortOf,
  devUrlOf,
  fail,
  keepingClaudeSettings,
  mode,
  modes,
  output,
  root,
  run,
  sleep,
  taskArgs,
  testRunning,
} from "./lib.ts";
import { webWindowPid } from "./web.ts";

/** The developer's command is for every mode's; a mode's, for its own alone. */
const all = mode === "development";
const named = all ? modes : [mode];
/** A dry run says what would stop and go, in the same order, and changes nothing. */
const dry = taskArgs.includes("--dry-run");
const say = (done: string, would: string) => console.log(dry ? would : done);

/** A test run holds the tests' devices and its data: nothing of theirs is stopped or removed under one. */
function noTestRun(): void {
  if (named.includes("test") && testRunning()) {
    fail("A test run is going, on the tests' devices and data: run this after it.");
  }
}

/** Each mode's dev server, as Ctrl-C would stop it, its devices that run, and the workspace's web window. */
async function stop(): Promise<void> {
  for (const name of named) {
    if (await answers(devUrlOf(name))) {
      say(
        `Stopped the dev server at ${devUrlOf(name)}.`,
        `Would stop the dev server at ${devUrlOf(name)}.`,
      );
      const pids = dry
        ? ""
        : await output("lsof", ["-ti", `tcp:${devPortOf(name)}`, "-sTCP:LISTEN"]);
      for (const pid of pids.split("\n").filter(Boolean)) {
        process.kill(Number(pid), "SIGTERM");
      }
      for (let waited = 0; !dry && (await answers(devUrlOf(name))); waited++) {
        if (waited === 20) {
          fail(`The dev server at ${devUrlOf(name)} did not stop: stop it, then run this again.`);
        }
        await sleep(500);
      }
    }
    if (await stopSimulator(name, dry)) {
      say(
        `Stopped the simulator ${deviceOf(name)}.`,
        `Would stop the simulator ${deviceOf(name)}.`,
      );
    }
    if (await stopEmulator(name, dry)) {
      say(`Stopped the emulator ${deviceOf(name)}.`, `Would stop the emulator ${deviceOf(name)}.`);
    }
  }
  const window = all ? await webWindowPid() : undefined;
  if (window) {
    say("Closed the workspace's web window.", "Would close the workspace's web window.");
    if (!dry) {
      process.kill(window, "SIGTERM");
      await sleep(1000);
    }
  }
}

async function teardownIos(): Promise<void> {
  for (const name of named) {
    if (await deleteSimulator(name, dry)) {
      say(
        `Deleted the simulator ${deviceOf(name)}.`,
        `Would delete the simulator ${deviceOf(name)}.`,
      );
    }
  }
}

async function teardownAndroid(): Promise<void> {
  for (const name of named) {
    if (await deleteEmulator(name, dry)) {
      say(
        `Deleted the emulator ${deviceOf(name)}.`,
        `Would delete the emulator ${deviceOf(name)}.`,
      );
    }
  }
}

/** A mode's local data is Void's (persistTo, vite.config.ts): the developer's in .void/v3, beside what Void
 * generates in .void/, which stays; another mode's in .void/<mode>. */
const dataOf = (name: string) => (name === "development" ? ".void/v3" : `.void/${name}`);
/** What the tasks and the dev servers made (lib.ts, devDir), and Xcode's and Gradle's builds of the apps. They are
 * every mode's, so they go only with all of it. Vite Task keeps each app's last build, and puts it back. */
const made = [
  ".dev",
  "native/ios/build",
  "native/android/build",
  "native/android/app/build",
  "native/android/keeper/build",
  "native/android/.gradle",
];

async function teardownData(): Promise<void> {
  for (const path of [...named.map(dataOf), ...(all ? made : [])]) {
    if (existsSync(join(root, path))) {
      const size = (await output("du", ["-sh", join(root, path)])).split("\t")[0].trim();
      if (!dry) {
        rmSync(join(root, path), { recursive: true, force: true });
      }
      say(`Removed ${path} (${size}).`, `Would remove ${path} (${size}).`);
    }
  }
}

const real = (path: string) => (existsSync(path) ? realpathSync(path) : path);

/** `vp config` (setup:hooks) points this checkout's git at .vite-hooks/_, which it fills. Git is set back, and that
 * folder removed, only when it is this project's hook that is on. */
async function teardownHooks(): Promise<void> {
  const top = await output("git", ["rev-parse", "--show-toplevel"]);
  const set = await output("git", ["config", "--local", "--get", "core.hooksPath"]);
  const ours = join(root, ".vite-hooks/_");
  if (!top || !set || real(resolve(top, set)) !== real(ours)) {
    return;
  }
  if (!dry) {
    await run("git", ["config", "--local", "--unset", "core.hooksPath"]);
    rmSync(ours, { recursive: true, force: true });
  }
  say("Turned the commit hook off.", "Would turn the commit hook off.");
}

/** The plugins `vp run setup:claude` installed for this folder, uninstalled from it, and .claude/settings.json kept
 * as it is committed: the folder is as a fresh clone is. Their marketplaces, which other projects may use, stay. */
async function teardownClaude(): Promise<void> {
  const here = await claudePluginsHere();
  await keepingClaudeSettings(async () => {
    for (const id of here) {
      if (!dry) {
        await run("claude", ["plugin", "uninstall", id, "--scope", "project"], { quiet: true });
      }
      say(
        `Uninstalled the Claude Code plugin ${id} from this folder.`,
        `Would uninstall the Claude Code plugin ${id} from this folder.`,
      );
    }
  });
}

/** mkcert takes its CA out of the stores it was trusted in (it asks for your password), and keeps the CA's own
 * files (`mkcert -CAROOT`): `vp run setup:certs` trusts the same one again. */
async function teardownCerts(): Promise<void> {
  if (dry) {
    console.log("Would take mkcert's CA out of the stores this machine trusts it in.");
    return;
  }
  await run("mkcert", ["-uninstall"]);
}

/** The packages `vp run setup:android` installed, out of the SDK that mise holds (ANDROID_HOME): sdkmanager and
 * avdmanager, which are mise's, stay. The Android app's next build installs them again. */
async function teardownSdk(): Promise<void> {
  if (await output("pgrep", ["-f", "qemu-system-[^ ]+ .*-avd "])) {
    fail("An emulator is running on this SDK: `vp run stop` stops this project's.");
  }
  const home = process.env.ANDROID_HOME ?? "";
  const there = androidPackages.filter((name) =>
    existsSync(join(home, ...name.split(";"), "package.xml")),
  );
  if (there.length === 0) {
    return;
  }
  if (!dry) {
    await run("sdkmanager", ["--uninstall", ...there]);
  }
  say(
    `Removed the Android SDK packages: ${there.join(", ")}.`,
    `Would remove the Android SDK packages: ${there.join(", ")}.`,
  );
}

/** The commit hook is the checkout's, the CA and the SDK this machine's: not a mode's to remove. */
function notAModes(what: string): void {
  if (!all) {
    fail(`${what} is not the ${mode} mode's: run this without \`--mode\`. Nothing was removed.`);
  }
}

const part = taskArgs.find((arg) => !arg.startsWith("--"));
if (part === undefined) {
  noTestRun();
  await stop();
  await teardownIos();
  await teardownAndroid();
  await teardownData();
  if (all) {
    await teardownHooks();
    await teardownClaude();
    console.log(
      [
        "Left, as other projects on this machine may use them:",
        "  mkcert's CA, which this machine trusts: `vp run teardown:certs`",
        "  the Android SDK packages: `vp run teardown:sdk`",
        ...Object.keys(claudeSettings().extraKnownMarketplaces).map(
          (name) =>
            `  the Claude Code marketplace ${name}: \`claude plugin marketplace remove ${name}\``,
        ),
      ].join("\n"),
    );
  }
} else if (part === "stop") {
  noTestRun();
  await stop();
} else if (part === "ios") {
  noTestRun();
  await teardownIos();
} else if (part === "android") {
  noTestRun();
  await teardownAndroid();
} else if (part === "data") {
  noTestRun();
  await stop();
  await teardownData();
} else if (part === "hooks") {
  notAModes("The commit hook");
  await teardownHooks();
} else if (part === "claude") {
  notAModes("The Claude Code plugins");
  await teardownClaude();
} else if (part === "certs") {
  notAModes("mkcert's CA");
  await teardownCerts();
} else if (part === "sdk") {
  notAModes("The Android SDK");
  await teardownSdk();
} else {
  fail("stop, ios, android, data, hooks, claude, certs or sdk");
}
