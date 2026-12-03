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
import { bootedSimulator, modeDevices, runningEmulator } from "./devices.ts";
import {
  answers,
  devUrl,
  fail,
  flowOutput,
  isPlatform,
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
if (!(await answers(devUrl))) {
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
if (rest.includes("--watch")) {
  // Maestro's own loop, for writing a flow: it runs the one file again at each save, and no pass is kept.
  if (!name) {
    fail(`Name the flow to watch: ${taskCommand(`flows:${platform} <flow> --watch`)}.`);
  }
  const output = flowOutput(platform, name);
  passed =
    platform === "web" || !device
      ? await webFlow(devUrl, output, name, ["--continuous"])
      : await phoneFlow(platform, device, devUrl, output, name, ["--continuous"]);
} else {
  passed = await runFlows(platform, name);
}
process.exit(passed ? 0 : 1);
