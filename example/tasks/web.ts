// The web app. In the workspace: a Chrome window of its own (its own profile in .dev/chrome, so it is found again
// and not confused with your browser's windows). `vp run test:web`: the flows (flows/) in Chromium, headless,
// against the test server, with data of its own. Each flow is a task of its own (flow.ts): a flow whose last pass
// still stands is replayed, and when they all are, no server is started.
//   vp run test:web                the flows that a change since their last pass touched
//   vp run test:web about          one flow
//   vp run test:web --no-cache     every flow, whatever changed
import { join } from "node:path";
import {
  devDir,
  devUrl,
  flowsKept,
  output,
  pruneFlowOutput,
  run,
  runFlows,
  startTestServer,
  taskArgs,
} from "./lib.ts";

const profile = join(devDir, "chrome");

/** The web window's Chrome, if it is running: its process id. */
export async function webWindowPid(): Promise<number | undefined> {
  const pid = await output("pgrep", [
    "-f",
    `Contents/MacOS/Google Chrome --user-data-dir=${profile}`,
  ]);
  return pid ? Number(pid.split("\n")[0]) : undefined;
}

/** Opens the web app's window, unless it is open. */
export async function openWebWindow(): Promise<void> {
  if (await webWindowPid()) {
    return;
  }
  await run("open", [
    "-na",
    "Google Chrome",
    "--args",
    `--user-data-dir=${profile}`,
    "--no-first-run",
    "--no-default-browser-check",
    `--app=${devUrl}`,
  ]);
}

if (import.meta.main) {
  const name = taskArgs.find((arg) => !arg.startsWith("--"));
  pruneFlowOutput("web");
  if (await flowsKept("web", name, "test")) {
    process.exit((await runFlows("web", name, "test")) ? 0 : 1);
  }
  const server = await startTestServer();
  let passed = false;
  try {
    passed = await runFlows("web", name, "test");
  } finally {
    await server.close();
  }
  process.exit(passed ? 0 : 1);
}
