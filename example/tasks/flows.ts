// The fast loop: the Maestro flows against what this mode runs, its dev server and the apps on it, with no build and
// no server started. The messages they send stay in that dev server's data.
//   vp run flows:web                          every web flow (tests/), in Chromium, headless
//   vp run flows:ios                          every phone flow (native/flows/), on the simulator
//   vp run flows:android send-message         one flow (native/flows/send-message.yaml), on the emulator
//   vp run flows:ios send-message --watch     again whenever the flow file is saved
//   vp run flows:web --mode agent             against the agent's dev server, and on its devices
import { bootedSimulator, modeDevices, runningEmulator } from "./devices.ts";
import {
  answers,
  devUrl,
  fail,
  maestroOutput,
  phoneFlows,
  startDev,
  taskArgs,
  taskCommand,
  webFlows,
} from "./lib.ts";

const [platform, ...rest] = taskArgs;
const name = rest.find((arg) => !arg.startsWith("--"));
const extra = rest.includes("--watch") ? ["--continuous"] : [];

if (!(await answers(devUrl))) {
  fail(`The dev server is not running at ${devUrl}: start it with ${startDev}.`);
}
let passed: boolean;
if (platform === "web") {
  passed = await webFlows(devUrl, maestroOutput("flows"), name, extra);
} else {
  const ios = platform === "ios";
  const device = ios ? await bootedSimulator(modeDevices) : await runningEmulator(modeDevices);
  if (!device) {
    fail(
      `No ${ios ? "simulator" : "emulator"} runs the app: start it with ${taskCommand(platform)}.`,
    );
  }
  passed = await phoneFlows(device, devUrl, maestroOutput("flows"), name, extra);
}
process.exit(passed ? 0 : 1);
