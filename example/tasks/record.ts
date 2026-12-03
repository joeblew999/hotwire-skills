// `vp run record`: a video of each flow (flows/) in both phone apps, or of the one named, on the tests' devices
// against the test server: .dev/videos/<flow>-<platform>.mp4, rendered by Maestro on this Mac. Maestro 2.13 records
// no web flow ("'record' command does not support web flows yet"), so the browser has none.
//   vp run record                  every flow, in both apps
//   vp run record new-message      one flow
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { installAndroid } from "./android.ts";
import { emulator, shutdownSimulator, simulator, stopEmulator } from "./devices.ts";
import { installIos } from "./ios.ts";
import {
  devDir,
  fail,
  flowFile,
  flowNames,
  phoneEnv,
  run,
  startTestServer,
  taskArgs,
  withReader,
} from "./lib.ts";

const [name] = taskArgs;
const videosDir = join(devDir, "videos");
const flows = flowNames().filter((flow) => !name || flow === name);
if (flows.length === 0) {
  fail(`No flow ${name ?? ""} in flows/ to record.`);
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
    const video = join(videosDir, `${flow}-${platform}.mp4`);
    // With the device's fingerprint reader beside it, as a flow's own run has (lib.ts, withReader).
    await withReader({ platform, id: device }, async (reader) => {
      await run(
        "maestro",
        ["--device", device, "record", ...phoneEnv(url), ...reader, flowFile(flow), video],
        { cwd: work },
      );
      return true;
    });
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
    await installAndroid(serial, server.url);
    await record("android", serial, server.url);
  } finally {
    await stopEmulator(serial);
  }
} finally {
  await server.close();
}
