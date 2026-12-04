// The fast loop: the Maestro flows (flows/) against what this mode runs, its dev server and the apps on it, with no
// build and no server started. Each flow on each platform is a task of its own (flow.ts), which Vite Task runs only
// if a file its last pass used has changed: after a change, the flows it can break run, and the others' passes are
// replayed. The messages they send stay in that dev server's data.
//   vp run flows:web                          the flows a change touched, in Chromium, headless
//   vp run flows:ios                          the same flows, in the iOS app on the simulator
//   vp run flows:android new-message          one flow (flows/new-message.yaml), in the Android app on the emulator
//   vp run flows:ios new-message --watch      that flow now, and again whenever its file is saved
//   vp run flows:web --mode agent             against the agent's dev server, and on its devices
//   vp run --no-cache flows:web               every flow in the browser, whatever changed
// A deployed app is no dev server: HOTWIRE_URL names its address, as it does for `vp run ios` and `vp run android`,
// which build the apps for it. One flow then runs against it as it is, and no pass is kept, as no server here notes
// the files the flow was made of. What a flow reads in Void's inbox, a deployed app does not have (lib.ts, inboxEnv).
//   HOTWIRE_URL=https://… vp run flows:web passkey-sign-up
import { bootedSimulator, modeDevices, runningEmulator } from "./devices.ts";
import {
  answers,
  devUrl,
  fail,
  flowOutput,
  isPlatform,
  mode,
  phoneFlow,
  runFlows,
  startDev,
  taskArgs,
  taskCommand,
  webFlow,
} from "./lib.ts";

const [platform, ...rest] = taskArgs;
const name = rest.find((arg) => !arg.startsWith("--"));
if (!isPlatform(platform)) {
  fail("Usage: node tasks/flows.ts web | ios | android [flow] [--watch]");
}
const deployed = process.env.HOTWIRE_URL;
const url = deployed ?? devUrl;
if (!deployed && !(await answers(devUrl))) {
  fail(`The dev server is not running at ${devUrl}: start it with ${startDev}.`);
}
const device =
  platform === "web"
    ? undefined
    : platform === "ios"
      ? await bootedSimulator(modeDevices)
      : await runningEmulator(modeDevices);
if (platform !== "web" && !device) {
  fail(
    `No ${platform === "ios" ? "simulator" : "emulator"} runs the app: start it with ${taskCommand(platform)}.`,
  );
}

let passed: boolean;
const watch = rest.includes("--watch");
if (deployed || watch) {
  // Maestro's own loop, for writing a flow: it runs the one file again at each save. Neither keeps a pass.
  if (!name) {
    fail(
      deployed
        ? `Name the flow to run against ${deployed}: HOTWIRE_URL=… ${taskCommand(`flows:${platform} <flow>`)}.`
        : `Name the flow to watch: ${taskCommand(`flows:${platform} <flow> --watch`)}.`,
    );
  }
  const output = flowOutput(platform, name, deployed ? "deployed" : mode);
  const extra = watch ? ["--continuous"] : [];
  passed =
    platform === "web" || !device
      ? await webFlow(url, output, name, extra)
      : await phoneFlow(platform, device, url, output, name, extra);
} else {
  passed = await runFlows(platform, name);
}
process.exit(passed ? 0 : 1);
