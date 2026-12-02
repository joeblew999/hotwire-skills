// `vp run workspace`: everything for working on the app, side by side across the screen: the web app in a window of
// its own (left), the Android emulator (middle) and the iOS simulator (right), the apps on the dev server. A change
// to a page shows in all three by itself (vite.config.ts); Swift or Kotlin needs `vp run ios` or `vp run android`.
// Run it again at any time: what is running stays, the apps are built only if they changed, and the windows are
// tiled again. When it starts the dev server, the server runs here, in this terminal, until Ctrl-C.
import { execFile, spawn } from "node:child_process";
import { runAndroid } from "./android.ts";
import { runIos } from "./ios.ts";
import { avds } from "./devices.ts";
import { answers, devUrl, fail, mode, output, root, run, waitFor } from "./lib.ts";
import { openWebWindow, webWindowPid } from "./web.ts";

if (mode !== "development") {
  fail(
    "The workspace is the developer's. An agent runs `vp dev --mode agent`, then tasks with `--mode agent`.",
  );
}

const devServer = (await answers(devUrl))
  ? undefined
  : spawn("vp", ["dev"], { cwd: root, stdio: "inherit" });
devServer?.on("exit", (code) => process.exit(code ?? 0));
await waitFor(devUrl);

// Each part on its own: one that fails is reported, and the rest, the dev server included, keeps running.
for (const [part, start] of [
  ["The web window", openWebWindow],
  ["The Android app", runAndroid],
  ["The iOS app", runIos],
  ["Tiling the windows", tile],
] as const) {
  await start().catch((error: unknown) => console.error(`${part} failed: ${String(error)}`));
}
console.log(
  `Workspace running: the web app at ${devUrl}, the Android emulator and the iOS simulator.`,
);

/** Tiles the three windows across the main screen. macOS lets a program move other apps' windows only with
 * Accessibility access for the terminal running it, which no program can grant itself: when it is missing, this
 * opens that Settings page. (In AppleScript under System Events, `column` is a UI class: no variable is named so.) */
async function tile(): Promise<void> {
  const emulatorPid = await output("pgrep", [
    "-f",
    `qemu-system-[^ ]+ .*-avd ${avds.workspace}( |$)`,
  ]);
  const simulatorPid =
    (await output("pgrep", ["-x", "DeviceHub"])) || (await output("pgrep", ["-x", "Simulator"]));
  const columns = [await webWindowPid(), emulatorPid, simulatorPid].map((pid) => Number(pid) || 0);
  const script = `
    tell application "Finder" to set screenBounds to bounds of window of desktop
    set columnWidth to (item 3 of screenBounds) div 3
    set screenHeight to item 4 of screenBounds
    set pids to {${columns.join(", ")}}
    tell application "System Events"
      repeat with i from 1 to 3
        if (item i of pids) > 0 then
          tell (first process whose unix id is (item i of pids))
            repeat 20 times
              if (count of windows) > 0 then exit repeat
              delay 0.5
            end repeat
            if (count of windows) > 0 then
              set position of window 1 to {columnWidth * (i - 1), 25}
              set size of window 1 to {columnWidth, screenHeight - 25}
            end if
          end tell
        end if
      end repeat
    end tell`;
  const error = await new Promise<string>((resolve) => {
    execFile("osascript", ["-e", script], (failed, _stdout, stderr) =>
      resolve(failed ? stderr : ""),
    );
  });
  const pane = /-25211|-1719|assistive access/.test(error)
    ? "Accessibility"
    : /-1743/.test(error)
      ? "Automation"
      : undefined;
  if (pane) {
    await run("open", [`x-apple.systempreferences:com.apple.preference.security?Privacy_${pane}`]);
    console.error(
      `Tiling the windows needs ${pane} access: switch on your terminal in the Settings page just opened, then run \`vp run workspace\` again.`,
    );
  } else if (error) {
    console.error(`Tiling the windows failed: ${error}`);
  }
}

if (devServer) {
  console.log("The dev server runs in this terminal: Ctrl-C stops it.");
}
