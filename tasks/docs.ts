// The guide (docs/): its links, and its screenshots and videos of the app, which the example's flows make. Those are
// kept out of git, on the repository's "docs-media" release, which GitHub shows in the guide's pages (docs/flows.md).
//   vp run check           (after the plugins' check) every link between the pages leads to a file, the hotwire skill
//                          names every page, and every screenshot and video the guide shows is on the release
//   vp run docs:links      every https:// link in the pages answers
//   vp run docs:publish    on a Mac: every test of the example (`vp run test:all`) and a video of each phone flow
//                          (`vp run record`), made again, then docs:upload
//   vp run docs:upload     what the example's last runs left in example/.dev/, as <shot>-<platform>.png and
//                          <flow>-<platform>.mp4, onto the release: each file replaces the one of its name, and the
//                          release's files that are no longer made are deleted
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fail, output, root, run } from "./lib.ts";

const docsDir = join(root, "docs");
const exampleDir = join(root, "example");
const mediaDir = join(root, ".dev/docs-media");
const release = "docs-media";
const platforms = ["web", "ios", "android"];

/** The Markdown this repository shows: the pages at its root, the app's own, the guide with its skill, and the other
 * plugins' skills. Paths from the root. */
function pages(): Array<string> {
  const found = ["README.md", "AGENTS.md", "example/README.md", "example/AGENTS.md"];
  for (const folder of ["docs", "plugins"]) {
    for (const file of readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })) {
      if (file.endsWith(".md")) {
        found.push(join(folder, file));
      }
    }
  }
  return found;
}

const read = (page: string) => readFileSync(join(root, page), "utf8");

/** Every Markdown link to a file leads to one, and the hotwire skill, which reads the guide's pages from the plugin's
 * own folder, names each page and no page that is not there. */
function checkLinks(): void {
  const broken: Array<string> = [];
  for (const page of pages()) {
    for (const [, target] of read(page).matchAll(/\]\(([^)\s]+)\)/g)) {
      const path = target.split("#")[0];
      if (path === "" || /^[a-z]+:/.test(path)) {
        continue;
      }
      if (!existsSync(join(root, dirname(page), path))) {
        broken.push(`${page} links ${target}, which is not a file`);
      }
    }
  }
  const skill = read("docs/skills/hotwire/SKILL.md");
  const guide = readdirSync(docsDir).filter((file) => file.endsWith(".md") && file !== "README.md");
  for (const page of guide) {
    if (!skill.includes(`\`${page}\``)) {
      broken.push(`docs/skills/hotwire/SKILL.md does not name the guide's page \`${page}\``);
    }
  }
  for (const [, page] of skill.matchAll(/`([a-z-]+\.md)`/g)) {
    if (!guide.includes(page)) {
      broken.push(`docs/skills/hotwire/SKILL.md names \`${page}\`, which is not a page in docs/`);
    }
  }
  if (broken.length > 0) {
    fail(broken.join("\n"));
  }
  console.log(`The links between ${pages().length} pages lead to files.`);
}

async function releaseFiles(): Promise<Array<string>> {
  const names = await output("gh", [
    "release",
    "view",
    release,
    "--json",
    "assets",
    "--jq",
    ".assets[].name",
  ]);
  return names === "" ? [] : names.split("\n");
}

/** Every screenshot and video the guide links is on the release. */
async function checkMedia(): Promise<void> {
  const linked = new Set(
    pages().flatMap((page) =>
      [...read(page).matchAll(/releases\/download\/docs-media\/([\w.-]+)/g)].map(
        ([, file]) => file,
      ),
    ),
  );
  const kept = await releaseFiles().catch((error: unknown) =>
    fail(
      `Could not list the ${release} release (${String(error)}): \`vp run docs:publish\` makes it.`,
    ),
  );
  // A file on the release that the guide doesn't link is only a warning: there is one release for every branch, so a
  // pull request's new screenshots are there before its page reaches main. The next upload removes what nothing makes.
  const unlinked = kept.filter((file) => !linked.has(file));
  if (unlinked.length > 0) {
    console.warn(
      `On the ${release} release but linked nowhere in this guide (another branch's, or left over):\n${unlinked.join("\n")}`,
    );
  }
  const missing = [...linked].filter((file) => !kept.includes(file));
  if (missing.length > 0) {
    fail(
      missing
        .map(
          (file) =>
            `${file} is linked in the guide but not on the release: run \`vp run docs:publish\`.`,
        )
        .join("\n"),
    );
  }
  console.log(`The guide links ${linked.size} files, all on the ${release} release.`);
}

/** Every https:// link answers. Addresses that stand for the reader's own (localhost, example.com) are not links. */
async function checkWeb(): Promise<void> {
  const urls = new Set<string>();
  for (const page of pages()) {
    for (const [url] of read(page).matchAll(/https:\/\/[^\s)>"'`\]]+/g)) {
      const link = url.replace(/[.,;:]+$/, "");
      if (!/\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|[\w.-]*example\.com)\b|[<{$]|…/.test(link)) {
        urls.add(link);
      }
    }
  }
  const dead: Array<string> = [];
  for (const url of urls) {
    const status = await fetch(url, { method: "GET", redirect: "follow" }).then(
      (response) => response.status,
      () => 0,
    );
    if (status === 0 || status >= 400) {
      dead.push(`${status || "no answer"}  ${url}`);
    }
  }
  if (dead.length > 0) {
    fail(dead.join("\n"));
  }
  console.log(`${urls.size} links answer.`);
}

/** The example's tests and its flows' videos, made again, with the example's own tools (mise loads them there). */
async function make(): Promise<void> {
  for (const task of ["test:all", "record"]) {
    await run("mise", ["exec", "--", "vp", "run", task], exampleDir);
  }
}

/** What the example's last runs left: each test run's screenshots (its flows' takeScreenshot steps), and the videos. */
function collect(): Array<string> {
  rmSync(mediaDir, { recursive: true, force: true });
  mkdirSync(mediaDir, { recursive: true });
  for (const platform of platforms) {
    const folder = join(exampleDir, ".dev/maestro", platform);
    const shots = existsSync(folder)
      ? readdirSync(folder, { recursive: true, encoding: "utf8" }).filter(
          (file) => file.includes("takeScreenshot/") && file.endsWith(".png"),
        )
      : [];
    if (shots.length === 0) {
      fail(
        `No screenshots from the example's ${platform} test run: \`vp run docs:publish\` runs it.`,
      );
    }
    for (const shot of shots) {
      copyFileSync(join(folder, shot), join(mediaDir, `${basename(shot, ".png")}-${platform}.png`));
    }
  }
  const videosDir = join(exampleDir, ".dev/videos");
  const videos = existsSync(videosDir)
    ? readdirSync(videosDir).filter((file) => file.endsWith(".mp4"))
    : [];
  if (videos.length === 0) {
    fail("No videos in example/.dev/videos/: `vp run docs:publish` records them.");
  }
  for (const video of videos) {
    copyFileSync(join(videosDir, video), join(mediaDir, video));
  }
  return readdirSync(mediaDir);
}

async function upload(): Promise<void> {
  const files = collect();
  try {
    await output("gh", ["release", "view", release]);
  } catch {
    // A prerelease, so that the repository's latest release stays its own.
    await output("gh", [
      "release",
      "create",
      release,
      "--prerelease",
      "--title",
      "The guide's screenshots and videos",
      "--notes",
      "Made by the example's Maestro flows (`vp run docs:publish`), and shown in docs/flows.md. Replaced on each publish.",
    ]);
  }
  await output("gh", [
    "release",
    "upload",
    release,
    ...files.map((file) => join(mediaDir, file)),
    "--clobber",
  ]);
  for (const stale of (await releaseFiles()).filter((file) => !files.includes(file))) {
    await output("gh", ["release", "delete-asset", release, stale, "--yes"]);
  }
  console.log(`${files.length} files on the ${release} release`);
}

const command = process.argv[2];
if (command === "check") {
  checkLinks();
  await checkMedia();
} else if (command === "links") {
  await checkWeb();
} else if (command === "publish") {
  await make();
  await upload();
} else if (command === "upload") {
  await upload();
} else {
  fail("Usage: node tasks/docs.ts check | links | publish | upload");
}
