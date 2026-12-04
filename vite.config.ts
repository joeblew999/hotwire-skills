// The repository's own tasks, for the guide (docs/) and the plugins: `vp run <name>`, their code in tasks/. The app's
// are example/vite.config.ts. Nothing is installed here: Vite+ (from mise.toml) runs these as they are, so this file
// imports nothing.
const task = (...command: Array<string>) => ({ command, cache: false });

export default {
  // The tasks are all there is to format and lint here: the app checks itself (example/), and Markdown stays as written.
  fmt: { ignorePatterns: ["example/**", "docs/**", "plugins/**", ".claude-plugin/**", "**/*.md"] },
  lint: { ignorePatterns: ["example/**"] },
  run: {
    tasks: {
      // What CI's "guide and plugins" job runs (.github/workflows/check.yml): the tasks' format and lint, the
      // marketplace and each plugin validated by Claude Code, the example in step with the repository, every link
      // between the pages, and every screenshot the guide shows on the docs-media release.
      check: task(
        "vp check",
        "node tasks/plugins.ts",
        "node tasks/example.ts",
        "node tasks/docs.ts check",
      ),
      // Every https:// link in the guide and the skills answers. By hand: other people's sites decide this one.
      "docs:links": task("node tasks/docs.ts links"),
      // The guide's screenshots (docs/flows.md), on a Mac: every test of the example, then the upload.
      "docs:publish": task("node tasks/docs.ts publish"),
      // Only the upload, of what the example's last runs left in example/.dev/.
      "docs:upload": task("node tasks/docs.ts upload"),
      // The example, deployed to this repository's own address (tasks/deploy.ts). Only when asked.
      deploy: task("node tasks/deploy.ts"),
    },
  },
};
