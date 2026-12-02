// Once, after `mise install` and `vp install` (`vp run setup` runs these, after the git hook):
//   vp run setup:certs      mkcert's CA, which signs the dev certificate, trusted by this machine, its browsers and Java
//   vp run setup:ios        Xcode's first-launch setup, the iOS simulator if it is missing, and the tests' simulator
//   vp run setup:android    the Android SDK packages the app builds with, and the two emulators (a few GB)
// sdkmanager and avdmanager come from mise (android-sdk); the SDK lives in ANDROID_HOME.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { arch, homedir, platform as system } from "node:os";
import { join } from "node:path";
import { avds, createTestSimulator } from "./devices.ts";
import { fail, output, run } from "./lib.ts";

/** Runs a command that asks questions, giving it the same answer to each. */
function answering(answer: string, command: string, args: Array<string>): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "ignore", "inherit"] });
    child.stdin.on("error", () => {});
    child.stdin.end(`${answer}\n`.repeat(100));
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} failed (${code})`)),
    );
  });
}

/** On Linux, Chromium reads trusted CAs from the NSS database in ~/.pki/nssdb, which only exists once Chrome has run,
 * and mkcert skips the browsers without it ("no Firefox and/or Chrome/Chromium security databases found"). So it is
 * made first, with certutil (libnss3-tools). A Mac's browsers read the system's store. TRUST_STORES, mkcert's own
 * setting, limits the stores (system, java, nss; all it finds by default): the phone apps' CI jobs need only Java's. */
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

async function setupIos(): Promise<void> {
  if (!(await output("xcodebuild", ["-version"]))) {
    fail(
      "Install Xcode from the App Store (https://apps.apple.com/app/xcode/id497799835), open it once, then run this again.",
    );
  }
  await run("xcodebuild", ["-runFirstLaunch"]);
  if (!/^iOS/m.test(await output("xcrun", ["simctl", "list", "runtimes"]))) {
    console.log("Downloading the iOS simulator");
    await run("xcodebuild", ["-downloadPlatform", "iOS"]);
  }
  await createTestSimulator();
  console.log((await output("xcodebuild", ["-version"])).split("\n")[0]);
}

async function setupAndroid(): Promise<void> {
  const image = `system-images;android-35;google_apis;${arch() === "arm64" ? "arm64-v8a" : "x86_64"}`;
  // Accepts the Android SDK licenses (https://developer.android.com/studio/terms) for the packages below.
  await answering("y", "sdkmanager", ["--licenses"]);
  await run("sdkmanager", [
    "--install",
    "platform-tools",
    "emulator",
    "platforms;android-35",
    "build-tools;35.0.0",
    image,
  ]);
  const existing = (await output("avdmanager", ["list", "avd", "-c"])).split("\n");
  for (const avd of Object.values(avds)) {
    if (!existing.includes(avd)) {
      await answering("no", "avdmanager", [
        "create",
        "avd",
        "-n",
        avd,
        "-k",
        image,
        "-d",
        "pixel_8",
      ]);
    }
  }
  console.log(`Emulators: ${Object.values(avds).join(", ")}`);
}

const platform = process.argv[2];
if (platform === "certs") {
  await setupCerts();
} else if (platform === "ios") {
  await setupIos();
} else if (platform === "android") {
  await setupAndroid();
} else {
  fail("certs, ios or android");
}
