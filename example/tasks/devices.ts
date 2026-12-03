// The devices. The workspace's are the developer's: an iPhone simulator in Device Hub and the "hotwire" emulator's
// window, with the apps on their dev server. The others are the "Hotwire Test" simulator and the "hotwire-test"
// emulator, each with a window of its own to watch: the test runs start them and stop them after, and an agent
// (`--mode agent`) runs its apps there. So neither touches the developer's apps, and both can work while they do.
import { execFile, spawn } from "node:child_process";
import { appId, devCa, devPortOf, mode, modes, output, run, sleep, testRunning } from "./lib.ts";

export type Device = "workspace" | "test";
/** This mode's devices: the developer's are the workspace's, the agent's the tests'. */
export const modeDevices: Device = mode === "development" ? "workspace" : "test";

const testSimulator = "Hotwire Test";
/** The emulators' AVDs, which `vp run setup:android` creates, and the ports they take (their serials). */
export const avds: Record<Device, string> = { workspace: "hotwire", test: "hotwire-test" };
const ports: Record<Device, number> = { workspace: 5554, test: 5556 };

type Simulator = { name: string; udid: string; state: string; deviceTypeIdentifier: string };
type SimulatorList = { devices: Record<string, Array<Simulator>> };

function isSimulatorList(value: unknown): value is SimulatorList {
  return typeof value === "object" && value !== null && "devices" in value;
}

async function iPhones(): Promise<Array<Simulator>> {
  const list: unknown = JSON.parse(
    (await output("xcrun", ["simctl", "list", "devices", "available", "--json"])) || "{}",
  );
  if (!isSimulatorList(list)) {
    return [];
  }
  return Object.entries(list.devices)
    .filter(([runtime]) => runtime.includes("iOS"))
    .flatMap(([, list]) => list)
    .filter((sim) => sim.name.startsWith("iPhone") || sim.name === testSimulator);
}

/** The device's simulator if it is running: the workspace's is any booted iPhone but the tests' own. */
export async function bootedSimulator(device: Device): Promise<string | undefined> {
  return (await iPhones()).find((sim) => sim.state === "Booted" && isDevice(sim, device))?.udid;
}

/** The device's simulator, booted and trusting mkcert's CA. The workspace's is a booted iPhone, else the first. */
export async function simulator(device: Device): Promise<string> {
  const matches = (await iPhones()).filter((sim) => isDevice(sim, device));
  const found = matches.find((sim) => sim.state === "Booted") ?? matches[0];
  if (!found) {
    throw new Error(
      `No ${device === "test" ? `"${testSimulator}"` : "iPhone"} simulator: run \`vp run setup:ios\`.`,
    );
  }
  if (found.state !== "Booted") {
    try {
      await boot(found.udid);
    } catch (error) {
      if (device !== "test" || found.name !== testSimulator) {
        throw error;
      }
      // The tests' simulator holds nothing to keep: each run installs its app and its CA. One that does not start
      // ("Invalid argument", or SpringBoard quitting again and again) is emptied and started again, once.
      console.log(
        `The "${testSimulator}" simulator did not start (${error instanceof Error ? error.message : String(error)}): emptying it and starting it again.`,
      );
      await simctl(["shutdown", found.udid]).catch(() => {});
      await simctl(["erase", found.udid]);
      await boot(found.udid);
    }
  }
  await run("xcrun", ["simctl", "keychain", found.udid, "add-root-cert", await devCa()]);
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

function isDevice(sim: Simulator, device: Device): boolean {
  return (sim.name === testSimulator) === (device === "test");
}

/** The tests' simulator, made once from the first iPhone's model and the newest iOS. */
export async function createTestSimulator(): Promise<void> {
  const sims = await iPhones();
  if (sims.some((sim) => sim.name === testSimulator)) {
    return;
  }
  const model = sims.find((sim) => sim.name.startsWith("iPhone"));
  if (!model) {
    throw new Error("No iPhone simulator to copy: install one in Xcode → Settings → Components.");
  }
  await run("xcrun", ["simctl", "create", testSimulator, model.deviceTypeIdentifier]);
}

/** The simulator's window, to watch: Device Hub (Xcode 27), or Simulator before it. */
export async function showSimulator(): Promise<void> {
  await run("open", ["-b", "com.apple.dt.Devices"], { quiet: true }).catch(() =>
    run("open", ["-b", "com.apple.iphonesimulator"], { quiet: true }).catch(() => {}),
  );
}

export async function shutdownSimulator(udid: string): Promise<void> {
  await run("xcrun", ["simctl", "shutdown", udid], { quiet: true }).catch(() => {});
}

/** The device's emulator if it is running, found by its AVD's name. */
export async function runningEmulator(device: Device): Promise<string | undefined> {
  const serials = (await output("adb", ["devices"]))
    .split("\n")
    .map((line) => line.split("\t")[0])
    .filter((serial) => serial.startsWith("emulator-"));
  for (const serial of serials) {
    const name = (await output("adb", ["-s", serial, "emu", "avd", "name"])).split("\n")[0].trim();
    if (name === avds[device]) {
      return serial;
    }
  }
  return undefined;
}

/** The device's emulator, started if it is not running, once it has booted. */
export async function emulator(device: Device): Promise<string> {
  let serial = await runningEmulator(device);
  if (!serial) {
    console.log(`Starting the emulator ${avds[device]}`);
    serial = `emulator-${ports[device]}`;
    const flags = [
      "-avd",
      avds[device],
      "-port",
      String(ports[device]),
      "-no-snapshot-save",
      "-no-boot-anim",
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
  // keyboard. Writing by stylus is turned off, on both emulators.
  await run("adb", [...shell, "settings", "put", "secure", "stylus_handwriting_enabled", "0"], {
    quiet: true,
  });
  if (device === "test") {
    // A cold boot on a busy machine can leave "System UI isn't responding" over the app, and no flow gets past it:
    // the tests' emulator shows no error dialogs (a crashed app still fails its flow), and closes any already open.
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

/** An emulator's own 127.0.0.1 is the emulator, not this Mac. `adb reverse` sends each mode's port there to this
 * Mac's, so the Android app opens the same address as the browser and the iOS app (lib.ts, devHostOf). It lasts
 * until the emulator or adb's server stops: so it is set whenever an emulator is asked for or an app is opened. */
async function reachMac(serial: string): Promise<void> {
  for (const name of modes) {
    const port = `tcp:${devPortOf(name)}`;
    await run("adb", ["-s", serial, "reverse", port, port], { quiet: true });
  }
}

export async function stopEmulator(serial: string): Promise<void> {
  await run("adb", ["-s", serial, "emu", "kill"], { quiet: true }).catch(() => {});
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
 * from a server that answers again. Never while a test run is going on these devices: its flows hold the apps. */
export async function relaunchApps(on: Device): Promise<Array<string>> {
  const relaunched: Array<string> = [];
  if (on === "test" && testRunning()) {
    return relaunched;
  }
  const udid = await bootedSimulator(on);
  if (udid) {
    await launchOnSimulator(udid).then(
      () => relaunched.push("iOS"),
      () => {},
    );
  }
  const serial = await runningEmulator(on);
  if (serial) {
    await launchOnEmulator(serial).then(
      () => relaunched.push("Android"),
      () => {},
    );
  }
  return relaunched;
}
