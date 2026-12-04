// The Android app (native/android/). `vp run android`: built (`vp run build:android`, cached by Vite Task: only a
// change to the app's files or its address builds it again), installed and opened on this mode's emulator, which is
// made the first time, against this mode's dev server (or HOTWIRE_URL), at the same address as the browser.
// `vp run test:android`: the same on the tests' emulator, against the test server, then the Maestro flows (flows/),
// or the one named, and the emulator stopped. Each flow is a task of its own (flow.ts): a flow whose last pass still
// stands is replayed, and when they all are, no server or emulator is started.
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { emulator, launchOnEmulator, stopEmulator } from "./devices.ts";
import {
  answers,
  devCa,
  devUrl,
  fail,
  flowsKept,
  mode,
  nativeDir,
  output,
  pruneFlowOutput,
  run,
  runFlows,
  startDev,
  startTestServer,
  taskArgs,
} from "./lib.ts";

const androidDir = join(nativeDir, "android");
const apk = join(androidDir, "app/build/outputs/apk/debug/app-debug.apk");
// Android keeps no passkeys itself: it asks the keepers the device has on (its settings' "Passwords, passkeys &
// accounts", which write the two settings below). An emulator comes with Google Password Manager, and that is what
// a deployed app's passkeys are kept by. It gives one only for a domain Google's own servers can read
// (/.well-known/assetlinks.json), which a name on this Mac is not: for those alone the example has a keeper of its
// own for tests (native/android/keeper), built with the app.
const keeperApk = join(androidDir, "keeper/build/outputs/apk/debug/keeper-debug.apk");
const keeperApp = "dev.hotwireskills.keeper";
const keeper = `${keeperApp}/${keeperApp}.KeeperService`;
const googles =
  "com.google.android.gms/com.google.android.gms.auth.api.credentials.credman.service.PasswordAndPasskeyService";

/** The emulator's keepers of passkeys, for an app at that address. A name on this Mac: the test keeper is installed
 * and new passkeys go to it, beside the keepers the emulator had. Any other address: the test keeper is taken off,
 * so nothing stands between the app and the emulator's own keeper. */
async function keepPasskeys(serial: string, url: string): Promise<void> {
  const settings = ["-s", serial, "shell", "settings"];
  const on = await output("adb", [...settings, "get", "secure", "credential_service"]);
  const others = on.split(":").filter((name) => name.includes("/") && name !== keeper);
  if (others.length === 0) {
    others.push(googles);
  }
  const local = new URL(url).hostname.endsWith(".localhost");
  if (local) {
    await run("adb", ["-s", serial, "install", "-r", keeperApk], { quiet: true });
  } else {
    await run("adb", ["-s", serial, "uninstall", keeperApp], { quiet: true }).catch(() => {});
  }
  const put = (setting: string, value: string) =>
    run("adb", [...settings, "put", "secure", setting, value], { quiet: true });
  await put("credential_service", [...others, ...(local ? [keeper] : [])].join(":"));
  await put("credential_service_primary", local ? keeper : others[0]);
}

/** The app for that address on a mode's emulator, whose serial it returns. The app is built first (from Vite Task's
 * cache when nothing changed): its build makes sure of the Android SDK (setup:android), which the emulator, made
 * the first time, runs on. Debug builds trust mkcert's CA, as a raw resource that network_security_config.xml
 * names. */
export async function installAndroid(name: string, url: string): Promise<string> {
  mkdirSync(join(androidDir, "app/src/debug/res/raw"), { recursive: true });
  copyFileSync(await devCa(), join(androidDir, "app/src/debug/res/raw/dev_ca.pem"));
  await run("vp", ["run", "build:android", `-Photwire.url=${url}`]);
  const serial = await emulator(name);
  await run("adb", ["-s", serial, "install", "-r", apk], { quiet: true });
  await keepPasskeys(serial, url);
  return serial;
}

/** This mode's app: on its dev server (or HOTWIRE_URL), on its emulator. */
export async function runAndroid(): Promise<void> {
  const url = process.env.HOTWIRE_URL ?? devUrl;
  const serial = await installAndroid(mode, url);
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
    let passed = false;
    try {
      await installAndroid("test", server.url);
      passed = await runFlows("android", name, "test");
    } finally {
      await server.close();
      await stopEmulator("test");
    }
    process.exit(passed ? 0 : 1);
  }
  if (!process.env.HOTWIRE_URL && !(await answers(devUrl))) {
    fail(`The dev server is not running at ${devUrl}: start it with ${startDev}.`);
  }
  await runAndroid();
}
