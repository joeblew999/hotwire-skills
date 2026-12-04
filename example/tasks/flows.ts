// The fast loop: the Maestro flows (flows/) against what this mode runs, its dev server and the apps on it, with no
// server started. Each flow on each platform is a task of its own (flow.ts), which Vite Task runs only if a file its
// last pass used has changed: after a change, the flows it can break run, and the others' passes are replayed. The
// messages they send stay in that dev server's data. A phone app that is running, as the workspace's is, is used as
// it is, with no build. One that is not is started for the run, as `vp run ios` and `vp run android` do, and its
// device stopped after: and not at all when every flow's pass is replayed.
//   vp run flows:web                          the flows a change touched, in Chromium, in a window to watch
//   vp run flows:ios                          the same flows, in the iOS app on the simulator
//   vp run flows:android new-message          one flow (flows/new-message.yaml), in the Android app on the emulator
//   vp run flows:ios new-message --watch      that flow now, and again whenever its file is saved
//   vp run flows:web --mode agent             against the agent's dev server, and on its devices
//   vp run flows:ios --headless               with no window: Device Hub is not opened (any flows:* or test:*)
//   vp run flows:web --no-cache               every flow in the browser, whatever changed
// A deployed app is no dev server: HOTWIRE_URL names its address, as it does for `vp run ios` and `vp run android`,
// which build the apps for it. One flow then runs against it as it is, and no pass is kept, as no server here notes
// the files the flow was made of. A flow that signs in, as each one that writes a message does, is not run there:
// the sign-in code is in Void's inbox on a dev server (flows/otp.js), and a deployed app sends it as real email,
// which would go to an address no one has.
//   HOTWIRE_URL=https://… vp run flows:web guide
import { basename } from "node:path";
import { runAndroid } from "./android.ts";
import { bootedSimulator, runningEmulator, stopEmulator, stopSimulator } from "./devices.ts";
import { runIos } from "./ios.ts";
import {
  answers,
  devUrl,
  fail,
  flowFile,
  flowFiles,
  flowOutput,
  flowsKept,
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
const watch = rest.includes("--watch");
// Maestro's own loop, for writing a flow: it runs the one file again at each save. Neither keeps a pass.
if ((deployed || watch) && !name) {
  fail(
    deployed
      ? `Name the flow to run against ${deployed}: HOTWIRE_URL=… ${taskCommand(`flows:${platform} <flow>`)}.`
      : `Name the flow to watch: ${taskCommand(`flows:${platform} <flow> --watch`)}.`,
  );
}
// A flow that signs someone in runs otp.js, itself or in a part of it (writing a message takes an account).
if (
  deployed &&
  name &&
  [...flowFiles(flowFile(name))].some((file) => basename(file) === "otp.js")
) {
  fail(
    `The flow ${name} signs in with an email code, which it reads in a dev server's inbox. ${deployed} sends ` +
      "real email and has no inbox: run a flow that signs no one in against it (guide, about), and sign in " +
      "there yourself, with an address of your own.",
  );
}
/** This mode's device, if it runs. */
const running = async () =>
  platform === "web"
    ? undefined
    : platform === "ios"
      ? await bootedSimulator(mode)
      : await runningEmulator(mode);
let device = await running();
/** A device that this run started is its own to stop: a device runs only while something uses it. */
let started = false;
if (platform !== "web" && !device && (deployed || watch || !(await flowsKept(platform, name)))) {
  await (platform === "ios" ? runIos() : runAndroid());
  started = true;
  device = await running();
}

let passed = false;
try {
  passed = await flows();
} finally {
  if (started) {
    await (platform === "ios" ? stopSimulator(mode) : stopEmulator(mode));
  }
}
process.exit(passed ? 0 : 1);

async function flows(): Promise<boolean> {
  if (!isPlatform(platform)) {
    return false;
  }
  if (!(deployed || watch)) {
    return runFlows(platform, name);
  }
  if (!name) {
    return false;
  }
  const output = flowOutput(platform, name, deployed ? "deployed" : mode);
  const extra = watch ? ["--continuous"] : [];
  return platform === "web" || !device
    ? webFlow(url, output, name, extra)
    : phoneFlow(platform, device, url, output, name, extra);
}
