// The web app. In the workspace: a Chrome window of its own (its own profile in .dev/chrome, so it is found again
// and not confused with your browser's windows). `vp run test:browser`: the web flows (tests/) in Chromium,
// headless, against the test server, with data of its own.
import { join } from "node:path";
import { devDir, devUrl, maestroOutput, output, run, startTestServer, webFlows } from "./lib.ts";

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
  const server = await startTestServer();
  let passed = false;
  try {
    passed = await webFlows(server.url, maestroOutput("web"));
  } finally {
    await server.close();
  }
  process.exit(passed ? 0 : 1);
}
