// The Android app (native/android/). `vp run android`: built (`vp run build:android`, cached by Vite Task: only a
// change to the app's files or its address builds it again), installed and opened on this mode's emulator, against
// this mode's dev server (or HOTWIRE_URL), at the same address as the browser. `vp run test:android`: the same on
// the tests' emulator, against the test server, then the Maestro flows (flows/), or the one named. Each flow
// is a task of its own (flow.ts): a flow whose last pass still stands is replayed, and when they all are, no server
// or emulator is started.
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { emulator, launchOnEmulator, modeDevices, stopEmulator } from "./devices.ts";
import {
  answers,
  devCa,
  devUrl,
  fail,
  flowsKept,
  nativeDir,
  pruneFlowOutput,
  run,
  runFlows,
  startDev,
  startTestServer,
  taskArgs,
} from "./lib.ts";

const androidDir = join(nativeDir, "android");
const apk = join(androidDir, "app/build/outputs/apk/debug/app-debug.apk");
// An emulator has nothing that keeps passkeys: the example's own keeper (native/android/keeper), built with the
// app, and its service as Android's settings name it.
const keeperApk = join(androidDir, "keeper/build/outputs/apk/debug/keeper-debug.apk");
const keeper = "dev.hotwireskills.keeper/dev.hotwireskills.keeper.KeeperService";

/** Builds the app with its address (from Vite Task's cache when nothing changed) and installs it on that emulator.
 * Debug builds trust mkcert's CA, as a raw resource that network_security_config.xml names. */
export async function installAndroid(serial: string, url: string): Promise<void> {
  mkdirSync(join(androidDir, "app/src/debug/res/raw"), { recursive: true });
  copyFileSync(await devCa(), join(androidDir, "app/src/debug/res/raw/dev_ca.pem"));
  await run("vp", ["run", "build:android", `-Photwire.url=${url}`]);
  await run("adb", ["-s", serial, "install", "-r", apk], { quiet: true });
  // The keeper becomes the emulator's: the two settings that Android's "Passwords, passkeys & accounts" screen
  // writes (the keepers that are on, and the one that new passkeys go to).
  await run("adb", ["-s", serial, "install", "-r", keeperApk], { quiet: true });
  for (const setting of ["credential_service", "credential_service_primary"]) {
    await run("adb", ["-s", serial, "shell", "settings", "put", "secure", setting, keeper], {
      quiet: true,
    });
  }
}

/** This mode's app: on its dev server (or HOTWIRE_URL), on its emulator. */
export async function runAndroid(): Promise<void> {
  const url = process.env.HOTWIRE_URL ?? devUrl;
  const serial = await emulator(modeDevices);
  await installAndroid(serial, url);
  await launchOnEmulator(serial);
  console.log(`The Android app is running in the emulator, against ${url}`);
}

if (import.meta.main) {
  if (process.argv.includes("--test")) {
    const name = taskArgs.find((arg) => !arg.startsWith("--"));
    pruneFlowOutput("android");
    if (await flowsKept("android", name, "test")) {
      process.exit((await runFlows("android", name, "test")) ? 0 : 1);
    }
    const server = await startTestServer();
    const serial = await emulator("test");
    let passed = false;
    try {
      await installAndroid(serial, server.url);
      passed = await runFlows("android", name, "test");
    } finally {
      await server.close();
      await stopEmulator(serial);
    }
    process.exit(passed ? 0 : 1);
  }
  if (!process.env.HOTWIRE_URL && !(await answers(devUrl))) {
    fail(`The dev server is not running at ${devUrl}: start it with ${startDev}.`);
  }
  await runAndroid();
}
