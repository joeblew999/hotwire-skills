// The devices. Each mode has two of its own, under one name (deviceOf): an iPhone simulator and an Android emulator.
// They are this project's alone: none is Xcode's own, another project's or another mode's. The task that first needs
// one makes it, a task that starts one for its own run stops it after, and `vp run teardown` deletes them by that
// name. So nothing is installed or running that no task has asked for, and what is removed is never in doubt.
// Every run shows them, to watch: a simulator in Device Hub, an emulator in a window of its own. A headless run
// (`--headless`, lib.ts) starts the emulator with no window and does not open Device Hub.
import { execFile, spawn } from "node:child_process";
import { arch } from "node:os";
import {
  appId,
  devCa,
  devPortOf,
  headless,
  modes,
  output,
  run,
  sleep,
  testRunning,
} from "./lib.ts";

/** A mode's devices, both by this one name, as its address is named (lib.ts, devHostOf): the developer's "hotwire",
 * the others' with their mode. */
export const deviceOf = (name: string) => (name === "development" ? "hotwire" : `hotwire-${name}`);
/** The simulator that setup made for the tests before the devices were named by mode: teardown deletes it too. */
const formerSimulators = ["Hotwire Test"];
/** Each mode's emulator has a port of its own, which is also its serial (emulator-5554, -5556, -5558). */
const portOf = (name: string) => 5554 + 2 * Math.max(modes.indexOf(name), 0);

/** The Android SDK packages the app builds with and the emulators run on: `vp run setup:android` installs them,
 * `vp run teardown:sdk` takes them out. The emulators' system image is this machine's kind. */
export const androidImage = `system-images;android-35;google_apis;${arch() === "arm64" ? "arm64-v8a" : "x86_64"}`;
export const androidPackages = [
  "platform-tools",
  "emulator",
  "platforms;android-36",
  "build-tools;35.0.0",
  androidImage,
];

type Simulator = { name: string; udid: string; state: string };
type Model = { name: string; identifier: string };
type Runtime = {
  identifier: string;
  version: string;
  platform?: string;
  isAvailable?: boolean;
  supportedDeviceTypes?: Array<Model>;
};

type SimulatorList = { devices: Record<string, Array<Simulator>> };
type RuntimeList = { runtimes: Array<Runtime> };
const isSimulatorList = (value: unknown): value is SimulatorList =>
  typeof value === "object" && value !== null && "devices" in value;
const isRuntimeList = (value: unknown): value is RuntimeList =>
  typeof value === "object" && value !== null && "runtimes" in value;

/** What `xcrun simctl list <what> --json` says, as text; an empty list when Xcode is not there. */
const listed = async (what: string) =>
  (await output("xcrun", ["simctl", "list", what, "--json"])) || "{}";

/** Every simulator, also one whose iOS is gone from this machine. */
async function simulators(): Promise<Array<Simulator>> {
  const list: unknown = JSON.parse(await listed("devices"));
  return isSimulatorList(list) ? Object.values(list.devices).flat() : [];
}

/** Which iPhone Pro a model is, by its number; 0 for any other model. */
const proNumber = (model: Model) => Number(/^iPhone (\d+) Pro$/.exec(model.name)?.[1] ?? 0);

/** A mode's simulator, if it has been made. */
const simulatorOf = async (name: string) =>
  (await simulators()).find((sim) => sim.name === deviceOf(name));

/** A mode's simulator if it is running. */
export async function bootedSimulator(name: string): Promise<string | undefined> {
  const found = await simulatorOf(name);
  return found?.state === "Booted" ? found.udid : undefined;
}

/** Makes a mode's simulator: the newest iPhone Pro that this machine's newest iOS runs, so it is the same model on
 * every Mac with the same Xcode. */
async function createSimulator(name: string): Promise<void> {
  const list: unknown = JSON.parse(await listed("runtimes"));
  const runtimes = isRuntimeList(list) ? list.runtimes : [];
  const newest = runtimes
    .filter((runtime) => runtime.platform === "iOS" && runtime.isAvailable !== false)
    .sort((a, b) => a.version.localeCompare(b.version, undefined, { numeric: true }))
    .at(-1);
  if (!newest) {
    throw new Error("This Mac has no iOS simulator to run: `vp run setup:ios` downloads it.");
  }
  const model = [...(newest.supportedDeviceTypes ?? [])]
    .sort((a, b) => proNumber(a) - proNumber(b))
    .at(-1);
  if (!model || proNumber(model) === 0) {
    throw new Error(`iOS ${newest.version} lists no iPhone Pro to make a simulator of.`);
  }
  console.log(`Making the simulator ${deviceOf(name)}: an ${model.name} on iOS ${newest.version}`);
  await simctl(["create", deviceOf(name), model.identifier, newest.identifier]);
}

/** A mode's simulator, made the first time, started if it is not running, and trusting mkcert's CA. */
export async function simulator(name: string): Promise<string> {
  if (!(await simulatorOf(name))) {
    await createSimulator(name);
  }
  const found = await simulatorOf(name);
  if (!found) {
    throw new Error(`The simulator ${deviceOf(name)} was not made.`);
  }
  if (found.state !== "Booted") {
    try {
      await boot(found.udid);
    } catch (error) {
      if (name === "development") {
        throw error;
      }
      // An agent's and the tests' simulators hold nothing to keep: each run installs its app and its CA. One that
      // does not start ("Invalid argument", or SpringBoard quitting again and again) is emptied and started again,
      // once. The developer's holds what they did in it, so it is theirs to empty.
      console.log(
        `The simulator ${found.name} did not start (${error instanceof Error ? error.message : String(error)}): emptying it and starting it again.`,
      );
      await simctl(["shutdown", found.udid]).catch(() => {});
      await simctl(["erase", found.udid]);
      await boot(found.udid);
    }
  }
  await run("xcrun", ["simctl", "keychain", found.udid, "add-root-cert", await devCa()]);
  if (!headless) {
    await showSimulator();
  }
  return found.udid;
}

/** One `xcrun simctl` command, given so many seconds; rejects with what it said if it fails or takes longer. */
function simctl(args: Array<string>, seconds = 60): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile("xcrun", ["simctl", ...args], { timeout: seconds * 1000 }, (error, _, stderr) => {
      if (error) {
        const said = stderr.trim().split("\n").at(-1);
        reject(new Error(said || `xcrun simctl ${args[0]} did not end in ${seconds}s`));
      } else {
        resolve();
      }
    });
  });
}

/** Starts a simulator and waits until it has started: `bootstatus -b` does both. */
const boot = (udid: string) => simctl(["bootstatus", udid, "-b"], 180);

/** The simulator's window, to watch: Device Hub (Xcode 27), or Simulator before it. */
export async function showSimulator(): Promise<void> {
  await run("open", ["-b", "com.apple.dt.Devices"], { quiet: true }).catch(() =>
    run("open", ["-b", "com.apple.iphonesimulator"], { quiet: true }).catch(() => {}),
  );
}

/** A mode's simulator stopped, if it runs. Whether it ran, which is all a dry run finds out. */
export async function stopSimulator(name: string, dry = false): Promise<boolean> {
  const udid = await bootedSimulator(name);
  if (udid && !dry) {
    await simctl(["shutdown", udid]);
  }
  return udid !== undefined;
}

/** A mode's simulator deleted with all it holds, stopped first if it runs: the next task that needs it makes it
 * again. Whether there was one, which is all a dry run finds out. */
export async function deleteSimulator(name: string, dry = false): Promise<boolean> {
  const names = new Set([deviceOf(name), ...(name === "test" ? formerSimulators : [])]);
  const found = (await simulators()).filter((sim) => names.has(sim.name));
  for (const sim of dry ? [] : found) {
    if (sim.state !== "Shutdown") {
      await simctl(["shutdown", sim.udid]).catch(() => {});
    }
    await simctl(["delete", sim.udid]);
  }
  return found.length > 0;
}

/** A mode's emulator if it is running, found by its name. */
export async function runningEmulator(name: string): Promise<string | undefined> {
  const serials = (await output("adb", ["devices"]))
    .split("\n")
    .map((line) => line.split("\t")[0])
    .filter((serial) => serial.startsWith("emulator-"));
  for (const serial of serials) {
    const avd = (await output("adb", ["-s", serial, "emu", "avd", "name"])).split("\n")[0].trim();
    if (avd === deviceOf(name)) {
      return serial;
    }
  }
  return undefined;
}

/** Whether a mode's emulator has been made. */
const emulatorMade = async (name: string) =>
  (await output("avdmanager", ["list", "avd", "-c"])).split("\n").includes(deviceOf(name));

/** A mode's emulator, made the first time and started if it is not running, once it has booted. The SDK it runs on
 * is there by then: the app is built first, and its build asks for the SDK (vite.config.ts, setup:android). */
export async function emulator(name: string): Promise<string> {
  let serial = await runningEmulator(name);
  if (!serial) {
    if (!(await emulatorMade(name))) {
      console.log(`Making the emulator ${deviceOf(name)}`);
      // avdmanager asks whether to make a hardware profile of your own: no, the Pixel 8's as it is.
      await answering("no", "avdmanager", [
        "create",
        "avd",
        "-n",
        deviceOf(name),
        "-k",
        androidImage,
        "-d",
        "pixel_8",
      ]);
    }
    console.log(`Starting the emulator ${deviceOf(name)}`);
    serial = `emulator-${portOf(name)}`;
    const flags = [
      "-avd",
      deviceOf(name),
      "-port",
      String(portOf(name)),
      "-no-snapshot-save",
      "-no-boot-anim",
      ...(headless ? ["-no-window"] : []),
    ];
    spawn("emulator", flags, { detached: true, stdio: "ignore" }).unref();
  }
  await run("adb", ["-s", serial, "wait-for-device"]);
  while ((await output("adb", ["-s", serial, "shell", "getprop", "sys.boot_completed"])) !== "1") {
    await sleep(1000);
  }
  const shell = ["-s", serial, "shell"];
  // An emulator counts as having a stylus, so the keyboard's first opening after each start brings up Gboard's
  // "Try out your stylus" over the app, and what is typed next goes into it: a flow's, or yours from the Mac's
  // keyboard. Writing by stylus is turned off, on every emulator.
  await run("adb", [...shell, "settings", "put", "secure", "stylus_handwriting_enabled", "0"], {
    quiet: true,
  });
  if (name !== "development") {
    // A cold boot on a busy machine can leave "System UI isn't responding" over the app, and no flow gets past it:
    // an agent's and the tests' emulators show no error dialogs (a crashed app still fails its flow), and close any
    // already open.
    await run("adb", [...shell, "settings", "put", "global", "hide_error_dialogs", "1"], {
      quiet: true,
    });
    await run(
      "adb",
      [...shell, "am", "broadcast", "-a", "android.intent.action.CLOSE_SYSTEM_DIALOGS"],
      {
        quiet: true,
      },
    );
  }
  await reachMac(serial);
  return serial;
}

/** Runs a command that asks questions, giving it the same answer to each. */
export function answering(answer: string, command: string, args: Array<string>): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "ignore", "inherit"] });
    child.stdin.on("error", () => {});
    child.stdin.end(`${answer}\n`.repeat(100));
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} failed (${code})`)),
    );
  });
}

/** An emulator's own 127.0.0.1 is the emulator, not this Mac. `adb reverse` sends each mode's port there to this
 * Mac's, so the Android app opens the same address as the browser and the iOS app (lib.ts, devHostOf). It lasts
 * until the emulator or adb's server stops: so it is set whenever an emulator is asked for or an app is opened. */
async function reachMac(serial: string): Promise<void> {
  for (const name of modes) {
    const port = `tcp:${devPortOf(name)}`;
    await run("adb", ["-s", serial, "reverse", port, port], { quiet: true });
  }
}

/** The process of a mode's emulator, if it runs: also of one that adb does not reach. */
export const emulatorPid = (name: string) =>
  output("pgrep", ["-f", `qemu-system-[^ ]+ .*-avd ${deviceOf(name)}( |$)`]);

/** A mode's emulator stopped, if it runs, and its process gone: a moment after adb loses it. Whether it ran, which
 * is all a dry run finds out. */
export async function stopEmulator(name: string, dry = false): Promise<boolean> {
  if (!(await emulatorPid(name))) {
    return false;
  }
  if (dry) {
    return true;
  }
  const serial = await runningEmulator(name);
  if (serial) {
    await run("adb", ["-s", serial, "emu", "kill"], { quiet: true }).catch(() => {});
  }
  for (let waited = 0; await emulatorPid(name); waited++) {
    if (waited === 60) {
      throw new Error(
        `The emulator ${deviceOf(name)} is still running: close its window, then run this again.`,
      );
    }
    await sleep(1000);
  }
  return true;
}

/** A mode's emulator deleted with all it holds (the apps, the passkeys made in them), stopped first if it runs: the
 * next task that needs it makes it again. Whether there was one, which is all a dry run finds out. */
export async function deleteEmulator(name: string, dry = false): Promise<boolean> {
  if (!(await emulatorMade(name))) {
    return false;
  }
  if (!dry) {
    await stopEmulator(name);
    await run("avdmanager", ["delete", "avd", "-n", deviceOf(name)], { quiet: true });
  }
  return true;
}

/** Opens the app again on a simulator: closed first, so it starts over and reads the path configuration. */
export async function launchOnSimulator(udid: string): Promise<void> {
  await run("xcrun", ["simctl", "terminate", udid, appId], { quiet: true }).catch(() => {});
  await run("xcrun", ["simctl", "launch", udid, appId], { quiet: true });
}

export async function launchOnEmulator(serial: string): Promise<void> {
  await reachMac(serial);
  await run("adb", ["-s", serial, "shell", "am", "force-stop", appId]);
  await run("adb", ["-s", serial, "shell", "am", "start", "-n", `${appId}/.MainActivity`], {
    quiet: true,
  });
}

/** The apps opened again on a mode's devices that are running: its dev server does this when the apps need a fresh
 * start (vite.config.ts): a path configuration changed, which they read only at launch, or they hold an error screen
 * from a server that answers again. Never on the tests' while a test run is going: its flows hold the apps. */
export async function relaunchApps(name: string): Promise<Array<string>> {
  const relaunched: Array<string> = [];
  if (name === "test" && testRunning()) {
    return relaunched;
  }
  const udid = await bootedSimulator(name);
  if (udid) {
    await launchOnSimulator(udid).then(
      () => relaunched.push("iOS"),
      () => {},
    );
  }
  const serial = await runningEmulator(name);
  if (serial) {
    await launchOnEmulator(serial).then(
      () => relaunched.push("Android"),
      () => {},
    );
  }
  return relaunched;
}
