# Rules for agents

This repo is a guide for developers (`docs/`), the app it describes (`example/`), and a Claude Code plugin
marketplace (`.claude-plugin/marketplace.json`) with four plugins of its own in `plugins/` (`hotwire`, `turbo`,
`stimulus`, `hotwire-native`).

- **One stack.** Hotwire (Turbo, Stimulus, Hotwire Native) on Void and Vite+ on Cloudflare Workers, styled
  with daisyUI, with server HTML from Hono JSX. Before adding a second way to do something, don't: make the
  one way better.
- **mise loads the tools, Vite+ does the rest.** `example/mise.toml` holds the tools, nothing else. Installing,
  the dev server, checks, tests, builds and every other command are Vite+: `vp` commands, and tasks in
  `vite.config.ts` (`run.tasks`: cached by Vite Task where files alone decide the result, such as the phone apps'
  builds and the browser tests, and uncached where devices or a running server do) whose code is TypeScript in `example/tasks/`, never shell scripts.
  What Vite Task can do (caching on inputs and arguments, `dependsOn`), a task does not do again. What they make goes in `example/.dev/`. Use a maintained Vite plugin before
  writing one, and when none fits, say in the config why.
- **Use the developer's commands.** An agent runs what a developer runs: `vp` and `vp run <task>`, never the steps
  inside a task by hand (`xcrun`, `adb`, `maestro`, `curl`, a browser of its own). When a task can't do what is
  needed, change the task, so the developer gets it too.
- **Developers first.** Everything a person needs is in `docs/` and `example/`: how it works, how to start,
  how to test, how to deploy. Skills never hold knowledge that the guide lacks.
- **One source.** How a part works is its guide page. The `hotwire` skill holds the rules and links each
  page by its raw GitHub URL. The `turbo`, `stimulus` and `hotwire-native` skills are about their library on
  any backend, and link the official docs.
- **The example proves it.** A rule goes into the guide or a skill only after it has run in `example/`.
  What the server answers gets a test in `example/src/app.test.tsx`; what the browser does gets a Maestro flow in
  `example/tests/`; what the phone apps do gets one in `example/native/flows/`. Change the example, its test, the
  guide page and the skill together.
- **Maestro: the MCP server to look, the tasks to run.** To look at the web app (the `chromium` device), the iOS
  simulator or the Android emulator, find a selector, or write and fix a flow step by step, use the Maestro MCP
  server (`.mcp.json`: `list_devices`, `inspect_screen`, `take_screenshot`, `run`; Claude Code asks to allow it when
  it starts in the repo). To run flows, use the tasks: `flows:*`, `test:*`, and `docs:publish` for the guide's
  screenshots and videos. They cost no tokens per step and run the same every time; never step through a whole flow with MCP.
- **Same code, separate data.** An agent works in the developer's checkout: one code, and a change shows in both
  their dev servers. Running, each has its own Vite mode, and so its own data (Void's `persistTo`), Vite cache
  (`cacheDir`), port and devices: the developer `development` (`vp dev`, `vp run workspace`; port 5173, `.void/`, the workspace's
  simulator and emulator), the agent `agent` (`vp dev --mode agent`, and `--mode agent` after any task; port 5174,
  `.void/agent`, the test devices), the test runs `test` (`.void/test`, emptied each run). So an agent adds
  `--mode agent` to `vp dev` and to every task it runs but `test:*`; the agent's and the tests' modes are always
  local (`VOID_REMOTE=0`, set by `vite.config.ts`).
- **Never copy another project's skill.** List it in `marketplace.json` from its owner: `github`, `npm`, or
  `git-subdir`. A `git-subdir` source takes a full `https://…git` URL, because the `owner/repo` shorthand
  clones over SSH. The entry's `name` is the plugin's own manifest name.
- **Short pages.** A guide page explains one part with the example's code, a way to check it, and what
  breaks. A skill is tables and rules, under 300 lines.
- **Bump `version`** in a plugin's `.claude-plugin/plugin.json` when its skill changes.

## The lifecycle

A change is done when every stage it touches is: not only the code.

| Stage | Commands (in `example/`) | Keep in step |
|---|---|---|
| Set up | `mise install`, `vp install`, `vp run setup` (the commit hook, mkcert, the devices) | `docs/01-getting-started.md` |
| Develop | the developer `vp run workspace`; an agent `vp dev --mode agent` | A table: `db/schema.ts`, then `vp exec void db generate`, committed |
| Look and write flows | the Maestro MCP server | A `takeScreenshot` where each flow checks |
| Test | `vp test`, `vp run flows:* --mode agent`, then `vp run test:all` (one test run at a time) | A test for each route, a flow for each behavior |
| Document | the page in `docs/`, then `vp run docs:publish` (needs a Mac) | `docs/11-flows.md` links each screenshot and video on the `docs-media` release, never in git (`vp run docs:check`) |
| Commit | the hook runs `vp staged` | A plugin's `version`, when its skill changed |
| CI | `.github/workflows/check.yml`, `native.yml` | The same commands as here, after mise loads the tools |
| Deploy | `vp run deploy`, only when the developer asks | `void.lock.json` committed in an app; migrations applied by the deploy; `email.from` (`void.config.ts`) on a domain the account sends from |
| Maintain | `vp update`, `mise upgrade` | `hono` stays at the version `void` requires (one Hono); joemasilotti/bridge-components moves in three places at once (`package.json`, `native/ios/project.yml`, `native/android/app/build.gradle.kts`) |

## Checks

CI (`.github/workflows/check.yml`) runs these on every pull request.

| What | Run |
|---|---|
| The example | In `example/`: `vp check` (formatting, lint, types), `vp test`, `vp run test:browser`, `vp build`, `vp run docs:check` |
| The phone apps (a Mac) | In `example/`: `vp run test:ios`, `vp run test:android` |
| Marketplace and plugins | `claude plugin validate .` and `claude plugin validate plugins/<name>` |
| Installing from the marketplace | With `CLAUDE_CONFIG_DIR` set to a scratch directory: `claude plugin marketplace add ./`, then `claude plugin install <name>@hotwire-skills` |
| Links in the guide | Every `https://` link answers 200 |
