// What this machine needs, each part by a task of its own:
//   vp run setup:certs      mkcert's CA, which signs the dev certificate, trusted by this machine, its browsers and Java
//   vp run setup:claude     the stack's Claude Code plugins, installed for this folder, or brought up to date
//   vp run setup:ios        Xcode's first-launch setup, and the iOS that the simulators run
//   vp run setup:android    the Android SDK packages the app builds with and the emulators run on (a few GB)
// `vp run setup` runs the first two, once. The other two are run by the apps' builds, each before its own
// (vite.config.ts, dependsOn), and each does nothing when what it installs is there: so a machine downloads them the
// first time a phone app is asked for, and never if none is. The devices are made the same way, by the task that
// first needs one (devices.ts). `vp run teardown` is the opposite (teardown.ts).
// sdkmanager and avdmanager come from mise (android-sdk); the SDK lives in ANDROID_HOME.
import { existsSync, mkdirSync } from "node:fs";
import { homedir, platform as system } from "node:os";
import { join } from "node:path";
import { androidPackages, answering } from "./devices.ts";
import {
  claudeListed,
  claudePluginsHere,
  claudeSettings,
  fail,
  keepingClaudeSettings,
  output,
  run,
} from "./lib.ts";

/** On Linux, Chromium reads trusted CAs from the NSS database in ~/.pki/nssdb, which only exists once Chrome has run,
 * and mkcert skips the browsers without it ("no Firefox and/or Chrome/Chromium security databases found"). So it is
 * made first, with certutil (libnss3-tools). A Mac's browsers read the system's store. TRUST_STORES, mkcert's own
 * setting, limits the stores (system, java, nss; all it finds by default). */
async function setupCerts(): Promise<void> {
  const nssdb = join(homedir(), ".pki", "nssdb");
  const stores = process.env.TRUST_STORES?.split(",");
  if (
    system() === "linux" &&
    (!stores || stores.includes("nss")) &&
    !existsSync(join(nssdb, "cert9.db"))
  ) {
    mkdirSync(nssdb, { recursive: true });
    await run("certutil", ["-d", `sql:${nssdb}`, "-N", "--empty-password"]);
  }
  await run("mkcert", ["-install"]);
}

/** Xcode ready to build, and an iOS for the simulators: each only when it is missing. */
async function setupIos(): Promise<void> {
  if (!(await output("xcodebuild", ["-version"]))) {
    fail(
      "Install Xcode from the App Store (https://apps.apple.com/app/xcode/id497799835), open it once, then run this again.",
    );
  }
  // Xcode says by its exit code whether its first-launch setup is still to do.
  await run("xcodebuild", ["-checkFirstLaunchStatus"], { quiet: true }).catch(() =>
    run("xcodebuild", ["-runFirstLaunch"]),
  );
  if (!/^iOS/m.test(await output("xcrun", ["simctl", "list", "runtimes"]))) {
    console.log("Downloading the iOS simulator");
    await run("xcodebuild", ["-downloadPlatform", "iOS"]);
  }
}

/** The Android SDK packages, when one is missing: each installed package has its package.xml, in its folder. */
async function setupAndroid(): Promise<void> {
  const home = process.env.ANDROID_HOME;
  if (!home) {
    fail(
      "ANDROID_HOME is not set: `mise install` loads the Android SDK's tools, in a shell opened after it.",
    );
  }
  const missing = androidPackages.filter(
    (name) => !existsSync(join(home, ...name.split(";"), "package.xml")),
  );
  if (missing.length === 0) {
    return;
  }
  console.log(`Installing the Android SDK packages: ${missing.join(", ")}`);
  // Accepts the Android SDK licenses (https://developer.android.com/studio/terms) for the packages.
  await answering("y", "sdkmanager", ["--licenses"]);
  await run("sdkmanager", ["--install", ...missing]);
}

/** The stack's Claude Code plugins, installed for this folder, and brought up to date when they are: each
 * marketplace .claude/settings.json names is added, or refreshed, then each plugin it turns on is installed for this
 * project, or updated. A project's settings alone install nothing
 * (https://code.claude.com/docs/en/plugins/loading.md#enabled-in-project-settings-but-not-installed). After this,
 * each marketplace's `autoUpdate` keeps them current. Without Claude Code, there is nothing to install. */
async function setupClaude(): Promise<void> {
  if (!(await output("claude", ["--version"]))) {
    console.log(
      "Claude Code is not installed (https://code.claude.com): `vp run setup:claude` installs its plugins once it is.",
    );
    return;
  }
  const { extraKnownMarketplaces, enabledPlugins } = claudeSettings();
  const known = await claudeListed<{ name: string }>(["marketplace", "list"]);
  await keepingClaudeSettings(async () => {
    for (const [name, { source }] of Object.entries(extraKnownMarketplaces)) {
      if (known.some((marketplace) => marketplace.name === name)) {
        await run("claude", ["plugin", "marketplace", "update", name]);
      } else {
        // A full https URL: GitHub's owner/repo shorthand clones over SSH, which needs a key.
        const url =
          source.source === "github" ? `https://github.com/${source.repo}.git` : source.url;
        await run("claude", ["plugin", "marketplace", "add", url]);
      }
    }
    const here = await claudePluginsHere();
    for (const [id, on] of Object.entries(enabledPlugins)) {
      if (on) {
        const verb = here.includes(id) ? "update" : "install";
        await run("claude", ["plugin", verb, id, "--scope", "project"]);
      }
    }
  });
}

const part = process.argv[2];
if (part === "certs") {
  await setupCerts();
} else if (part === "claude") {
  await setupClaude();
} else if (part === "ios") {
  await setupIos();
} else if (part === "android") {
  await setupAndroid();
} else {
  fail("certs, claude, ios or android");
}
