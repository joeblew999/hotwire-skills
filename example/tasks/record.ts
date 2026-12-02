// `vp run record`: a video of each phone flow (native/flows/), or of the one named, on the tests' devices against the
// test server: .dev/videos/<flow>-<platform>.mp4, rendered by Maestro on this Mac. Maestro 2.13 records no web flow
// ("'record' command does not support web flows yet"), so the web app has none.
//   vp run record                  every phone flow, on both apps
//   vp run record send-message     one flow
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { emulatorUrl, installAndroid } from "./android.ts";
import { emulator, shutdownSimulator, simulator, stopEmulator } from "./devices.ts";
import { installIos } from "./ios.ts";
import { devDir, fail, nativeDir, phoneEnv, run, startTestServer, taskArgs } from "./lib.ts";

const [name] = taskArgs;
const flowsDir = join(nativeDir, "flows");
const videosDir = join(devDir, "videos");
const flows = readdirSync(flowsDir).filter(
  (file) => file.endsWith(".yaml") && (!name || file === `${name}.yaml`),
);
if (flows.length === 0) {
  fail(`No phone flow ${name ?? ""} in native/flows/ to record.`);
}
if (!name) {
  // Every flow is recorded again, so a video of a flow that is gone goes too.
  rmSync(videosDir, { recursive: true, force: true });
}

/** Records the flows on one device. Maestro runs in a folder of its own, where the flows' takeScreenshot steps leave
 * their files. */
async function record(platform: "ios" | "android", device: string, url: string): Promise<void> {
  const work = join(devDir, "record");
  mkdirSync(work, { recursive: true });
  mkdirSync(videosDir, { recursive: true });
  for (const flow of flows) {
    const video = join(videosDir, `${basename(flow, ".yaml")}-${platform}.mp4`);
    await run(
      "maestro",
      ["--device", device, "record", ...phoneEnv(url), join(flowsDir, flow), video],
      { cwd: work },
    );
    console.log(`Recorded ${video}`);
  }
}

const server = await startTestServer();
try {
  const udid = await simulator("test");
  try {
    await installIos(udid, server.url);
    await record("ios", udid, server.url);
  } finally {
    await shutdownSimulator(udid);
  }
  const serial = await emulator("test");
  try {
    await installAndroid(serial, emulatorUrl(server.port));
    await record("android", serial, server.url);
  } finally {
    await stopEmulator(serial);
  }
} finally {
  await server.close();
}
