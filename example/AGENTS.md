# The app's rules for agents

A Hotwire app on Void: the server renders HTML with Hono JSX, Turbo and Stimulus run in the browser, the same pages run
in the Hotwire Native phone apps (`native/`), and it deploys to Cloudflare Workers. How each part works is
[the guide](https://github.com/joeblew999/hotwire-skills/tree/main/docs); the `hotwire` Claude Code plugin from that
repository has the same pages and the rules for where each part goes.

- **One stack.** Hotwire (Turbo, Stimulus, Hotwire Native) on Void and Vite+ on Cloudflare Workers, styled with
  daisyUI, with server HTML from Hono JSX. Before adding a second way to do something, don't: make the one way better.
- **Skills first.** `.claude/settings.json` names a Claude Code plugin for each part of the stack, which
  `vp run setup` installs (`vp run setup:claude` alone; a project's settings install none). Before work on a part,
  load its skill, and never answer about it from memory: `hotwire` (where each page, form, frame, stream, controller
  and test goes), `void` (Void: routes, generators, data, auth, deploying; it reads `node_modules/void/docs`, the
  version installed), `turbo` (Drive, forms, Frames, Streams), `stimulus` (controllers), `hotwire-native` (the phone
  apps), `daisyui` (markup and themes), `cloudflare` (Workers and its products). A change that touches several parts
  loads each of their skills.
- **mise loads the tools, Vite+ does the rest.** `mise.toml` holds the tools, nothing else. Installing, the dev
  server, checks, tests, builds and every other command are Vite+: `vp` commands, and tasks in `vite.config.ts`
  (`run.tasks`) whose code is TypeScript in `tasks/`, never shell scripts. A task is cached by Vite Task where files
  decide the result (the phone apps' builds, each Maestro flow) and uncached where it only starts devices or a
  server. What Vite Task can do (caching on the files a task reads, on arguments and variables, `dependsOn`), a task
  does not do again. What the tasks make goes in `.dev/`. Use a maintained Vite plugin before writing one, and when
  none fits, say in the config why.
- **Use the developer's commands.** An agent runs what a developer runs: `vp` and `vp run <task>`, never the steps
  inside a task by hand (`xcrun`, `adb`, `maestro`, `curl`, a browser of its own). When a task can't do what is
  needed, change the task, so the developer gets it too.
- **Maestro: the MCP server to look, the tasks to run.** To look at the web app (the `chromium` device), the iOS
  simulator or the Android emulator, find a selector, or write and fix a flow step by step, use the Maestro MCP
  server (`.mcp.json`: `list_devices`, `inspect_screen`, `take_screenshot`, `run`). To run flows, use the tasks:
  `flows:*` and `test:*`. They cost no tokens per step and run the same every time; never step through a whole flow
  with MCP.
- **Same code, separate data.** An agent works in the developer's checkout: one code, and a change shows in both
  their dev servers. Running, each has its own Vite mode, and so its own address (a name under `.localhost`, with
  cookies and passkeys of its own), data (Void's `persistTo`), Vite cache (`cacheDir`) and devices: the developer
  `development` (`vp dev`, `vp run workspace`; `https://hotwire.localhost:5173`, `.void/`, the `hotwire` simulator
  and emulator), the agent `agent` (`vp dev --mode agent`, and `--mode agent` after any task;
  `https://agent.hotwire.localhost:5174`, `.void/agent`, `hotwire-agent`), the test runs `test`
  (`https://test.hotwire.localhost:4173`, `.void/test`, emptied and seeded each run, `hotwire-test`). A task makes a
  mode's device the first time it needs it, and stops one it started when it ends: an agent leaves none of its own
  running (`vp run stop --mode agent`). So an agent adds
  `--mode agent` to `vp dev` and to every task it runs but `test:*`, `ci` and `record`, and `--headless` to every
  `flows:*` and `test:<platform>` it runs, so its windows never take the developer's screen, unless the developer asks
  to watch; the agent's and the tests'
  modes are always local (`VOID_REMOTE=0`, set by `vite.config.ts`). Data starts from `db/seed.ts`, by
  `vp run seed`: never `vp exec void db seed` or `reset`, which empty whichever mode's data a `vp` command last
  read the config for, the developer's included.
- **Leave the developer's apps working.** A page change reaches their apps by itself. A change to Swift or Kotlin does
  not: their apps are the old build until built again. When such a change is done and their dev server is running,
  run `vp run ios` and `vp run android` without the mode too, so their simulator and emulator have it.
- **A change comes with its proof.** What the server answers gets a test in `src/routes.test.tsx` (what `auth.ts`
  answers, in `src/auth.test.ts`); what a page does gets a Maestro flow in `flows/`. A new route is a signed-in
  person's (`signedIn(c)`, its first line) or named open to anyone in that test: never neither.
- **One flow, three places.** The pages are the same HTML in the browser and in both phone apps, so a flow is
  written once and runs in all three (`flows:web`, `flows:ios`, `flows:android`). Only what the apps draw themselves
  (their bars, tabs, native buttons, sheets and alerts) is a step for one platform, under `runFlow: when:` in the
  same file. Never a second file for a platform, and never a step copied into one.
- **Only the flows a change touched.** Each Maestro flow is a task that Vite Task replays until a file its pages
  are made of changes (the guide's Testing page). So after a change, run all of a platform's flows,
  `vp run flows:web --mode agent`: the ones the change can break run, the others are replayed. A name after it runs
  that flow alone (`vp run flows:web about`): anyone picks. The command is all there is to type: never a script of
  your own around it, never `--no-cache` to be sure, and when a flow's pass is replayed that should not be, fix what
  the flow's task reads (`tasks/flow.ts`), so the developer gets it too.
- **Verify as a developer does, once.** While working: the dev server's hot refresh and `flows:*` against it. Before
  a pull request: `vp run test:all`, one test run at a time, which also runs only what changed since its last pass.
  Never push to see whether CI passes.

## The lifecycle

A change is done when every stage it touches is: not only the code.

| Stage                | Commands                                                                                                                                                                                                                   | Keep in step                                                                                                                                                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Set up               | `mise install`, `vp install`, `vp run setup` (the commit hook, mkcert, the Claude Code plugins, the first messages); what the phone apps need is installed, and each mode's devices made, the first time a task needs them | `vp run teardown` is its opposite (`--dry-run` first says what goes), the developer's devices and data included; an agent runs it, and `vp run stop`, with `--mode agent` for its own alone                                               |
| Develop              | the developer `vp run workspace`; an agent `vp dev --mode agent`                                                                                                                                                           | A table: `db/schema.ts`, then `vp exec void db generate`, committed. The data a checkout and each test run start from: `db/seed.ts`, then `vp run seed` with the dev server stopped                                                       |
| Look and write flows | the Maestro MCP server                                                                                                                                                                                                     | A `takeScreenshot` where each flow checks                                                                                                                                                                                                 |
| Test                 | `vp test`, `vp run flows:* --mode agent` (the flows the change touched), then `vp run test:all` (what CI runs, then the same flows in both phone apps)                                                                     | A test for each route, one flow for each behavior                                                                                                                                                                                         |
| Commit               | the hook runs `vp staged`                                                                                                                                                                                                  |                                                                                                                                                                                                                                           |
| CI                   | `.github/workflows/check.yml` runs `vp run ci` on every pull request and on main: `vp check`, `vp test`, `vp build`, `vp run test:web --headless`                                                                          | The flows in the phone apps are a Mac's, never CI's: `vp run test:all` before a pull request, with what passed in its description                                                                                                         |
| Deploy               | `vp run deploy`, only when the developer asks; then `HOTWIRE_URL=https://… vp run flows:web guide`, a flow that signs no one in, against the deployed app                                                                  | `void.lock.json` committed; migrations applied by the deploy; the sender (`HOTWIRE_EMAIL_FROM`, `void.config.ts`) on a subdomain the account sends from; never a flow that asks for a code against a deployed app, which sends real email |
| Maintain             | `vp update`, `mise upgrade`                                                                                                                                                                                                | `hono` stays at the version `void` requires (one Hono); joemasilotti/bridge-components moves in three places at once (`package.json`, `native/ios/project.yml`, `native/android/app/build.gradle.kts`)                                    |
