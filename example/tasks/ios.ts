// The iOS app (native/ios/). `vp run ios`: built (`vp run build:ios`, cached by Vite Task: only a change to the app's
// files or its address builds it again), installed and opened on this mode's simulator, against this mode's dev
// server (or HOTWIRE_URL). `vp run test:ios`: the same on the tests' simulator, against the test server, then
// the Maestro flows (flows/) on it, or the one named. Each flow is a task of its own (flow.ts): a flow whose
// last pass still stands is replayed, and when they all are, no server or simulator is started.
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
  flowsKept,
  nativeDir,
  pruneFlowOutput,
  run,
  runFlows,
  startDev,
  startTestServer,
  taskArgs,
} from "./lib.ts";

const app = join(nativeDir, "ios/build/Build/Products/Debug-iphonesimulator/HotwireExample.app");

/** Builds the app with its address (from Vite Task's cache when nothing changed) and installs it. */
export async function installIos(udid: string, url: string): Promise<void> {
  // The app's passkeys belong to the server's name (native/ios/App/App.entitlements). A name on this Mac is asked
  // for the app by the simulator itself (the project's HOTWIRE_DOMAIN_MODE); any other, by Apple's servers.
  const { hostname } = new URL(url);
  const domain = [`HOTWIRE_HOST=${hostname}`];
  if (!hostname.endsWith(".localhost")) {
    domain.push("HOTWIRE_DOMAIN_MODE=");
  }
  // The domain names the app by its team and its bundle identifier (routes/.well-known/, APPLE_TEAM_ID). A build
  // for the simulator is signed by no one, so any team does: without one Xcode takes this Mac's own.
  const team = `DEVELOPMENT_TEAM=${process.env.APPLE_TEAM_ID ?? "XXXXXXXXXX"}`;
  await run("vp", ["run", "build:ios", `HOTWIRE_URL=${url}`, ...domain, team]);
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
    const name = taskArgs.find((arg) => !arg.startsWith("--"));
    pruneFlowOutput("ios");
    if (await flowsKept("ios", name, "test")) {
      process.exit((await runFlows("ios", name, "test")) ? 0 : 1);
    }
    const server = await startTestServer();
    const udid = await simulator("test");
    let passed = false;
    try {
      await installIos(udid, server.url);
      passed = await runFlows("ios", name, "test");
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
