// The iOS app (native/ios/). `vp run ios`: built (`vp run build:ios`, cached by Vite Task: only a change to the app's
// files or its address builds it again), installed and opened on this mode's simulator, against this mode's dev
// server (or HOTWIRE_URL). `vp run test:ios`: the same on the tests' simulator, against the test server, then
// the Maestro flows (native/flows/) on it.
import { join } from "node:path";
import {
  launchOnSimulator,
  modeDevices,
  showSimulator,
  shutdownSimulator,
  simulator,
} from "./devices.ts";
import {
  answers,
  devUrl,
  fail,
  maestroOutput,
  nativeDir,
  phoneTest,
  run,
  startDev,
  startTestServer,
} from "./lib.ts";

const app = join(nativeDir, "ios/build/Build/Products/Debug-iphonesimulator/HotwireExample.app");

/** Builds the app with its address (from Vite Task's cache when nothing changed) and installs it. */
export async function installIos(udid: string, url: string): Promise<void> {
  await run("vp", ["run", "build:ios", `HOTWIRE_URL=${url}`]);
  await run("xcrun", ["simctl", "install", udid, app]);
}

/** This mode's app: on its dev server (or HOTWIRE_URL), on its simulator, which the workspace shows. */
export async function runIos(): Promise<void> {
  const url = process.env.HOTWIRE_URL ?? devUrl;
  const udid = await simulator(modeDevices);
  if (modeDevices === "workspace") {
    await showSimulator();
  }
  await installIos(udid, url);
  await launchOnSimulator(udid);
  console.log(`The iOS app is running in the simulator, against ${url}`);
}

if (import.meta.main) {
  if (process.argv.includes("--test")) {
    const server = await startTestServer();
    const udid = await simulator("test");
    let passed = false;
    try {
      await installIos(udid, server.url);
      passed = await phoneTest(udid, server.url, maestroOutput("ios"), () => Promise.resolve(udid));
    } finally {
      await server.close();
      await shutdownSimulator(udid);
    }
    process.exit(passed ? 0 : 1);
  }
  if (!process.env.HOTWIRE_URL && !(await answers(devUrl))) {
    fail(`The dev server is not running at ${devUrl}: start it with ${startDev}.`);
  }
  await runIos();
}
