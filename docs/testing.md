# Testing

```sh
vp test
```

runs [`src/routes.test.tsx`](../example/src/routes.test.tsx) with Vitest, which is part of Vite+. The tests ask the
app's routes what the server owes Turbo and the phone apps:

- Pages render the document, with the bundle's tags tracked in `<head>`, and leave out the navbar in the apps.
- The inline form answers with `text/vnd.turbo-stream.html`, puts the message first, replaces the form, and
  broadcasts it. An empty message gets `422`.
- The standalone form redirects with `303`, to `/` in a browser and to `/refresh_historical_location` in the
  apps. An empty message renders the page with `422`.
- A frame request gets the frame alone, and a plain visit gets the whole page.
- Unknown paths get `404`.

## How the tests work

No server runs. The test file loads every file in `routes/` and serves each on the address its path gives it, as
Void does (`index` is its folder, `[id]` a parameter), with `src/main.ssr.tsx` for every other address: a test asks
with `app.request(path, init)`. Tests run in Node, not in a Worker, so the Cloudflare
bindings are replaced with fakes ([Void's testing guide](https://void.cloud/guide/testing)):

```ts
vi.mock("void/db", () => ({ db: { select, insert }, desc, getBookmark }));   // an in-memory list of rows
vi.mock("void/live", () => ({ defineLiveStream: () => ({ publish }) }));        // records what was broadcast
```

Add a test next to each route you add: what it answers, with which status and content type, for a browser and
for the apps.

## Tests in a real browser

```sh
vp run test:browser
```

starts a Void dev server in Vite's test mode (port 4173), and runs the
[Maestro](https://maestro.dev) flows in [`tests/`](../example/tests) in Chromium against it: the same server, and the
same kind of flows, as the phone apps' ([Hotwire Native](hotwire-native.md)). Maestro checks the certificate as
any browser does, so mkcert's CA must be trusted (`vp run setup:certs`); nothing skips the check. On Linux, Chromium
trusts it through `~/.pki/nssdb`, which exists only once Chrome has run: `setup:certs` makes it first, with `certutil`
(`libnss3-tools`), or mkcert says "no Firefox and/or Chrome/Chromium security databases found" and every flow stops
at a certificate error.

Test mode is how the test server gets data of its own: `vite.config.ts` gives Void's `persistTo` the folder
`.void/test` in that mode, which the run empties first, and sets `VOID_REMOTE=0`, Void's switch that keeps the data
local even in a project that turns remote mode on. Your own data, in `.void/`, stays as it was. A dev server is what
Void gives the most: it applies the migrations when it starts, has a session secret of its own, and catches the email
the app sends in its inbox, where the sign-in flows read their code ([Signing in](sign-in.md)). It watches no
files, so a page never reloads while a flow runs. The production build is checked by `vp build`.

One test run at a time: they all serve on port 4173 and keep their data in `.void/test`, so a second one stops with
"Another test run is running". `vp run test:all` runs them one after another: what CI runs (`vp run ci`), then the
phone apps' flows ([Hotwire Native](hotwire-native.md#testing-the-apps)).

Only the flows a change touched run: [below](#only-the-flows-a-change-touched).

| Flow | Checks |
|---|---|
| `turbo-drive.yaml` | Following links reaches each page, About and back |
| `inline-form.yaml` | The message appears in place, with the "Message sent." notice, and the form empties; an empty message shows its error |
| `live-updates.yaml` | A message from another browser (`send.js`, a plain form post) reaches the open page once, and still does after it followed links away and back; the page that sends shows its own message once |
| `otp-sign-in.yaml` | The email's code form replaces the email form; a wrong code shows Better Auth's error; the code from the email in Void's inbox (`otp.js`) signs in, and Sign out signs out |
| `stats-frame.yaml` | The lazy frame loads from `/stats` when it comes into view |
| `standalone-form.yaml` | The form on `/messages/new` redirects to the messages, which show the new one and the notice the form left, and the footer the D1 bookmark the cookie carried |
| `search-messages.yaml` | The search field filters the messages, one that arrived live included, and says when none match |
| `about.yaml` | The About page's appearance turns dark and back to the device's; "Rate this app" is not in a browser |

A flow sees the page as a person does: what shows, never the page's JavaScript.

- On the web, a field's `aria-label` is its `id` (`tapOn: { id: "Message" }`), and its text is what is typed in
  it, or its placeholder when it is empty.
- Each piece of text is its own: a `<p>` with a `<code>` in it is two texts, and an element below the fold is not
  shown until a `scrollUntilVisible` brings it into view.
- Text matches the whole text, ignoring case. A checkbox's state cannot be read, and a transparent element
  counts as shown: show state as text, and hide what is off.
- A broadcast sent before the page has subscribed is not for it: the flow sends again until one arrives
  (`retry`). Broadcasts arrive in order, so once a later one shows, the page has had the earlier ones.
- A flow sees only the screen, and on the dev server the list is as long as your data: what a flow uses goes
  where a person finds it without scrolling (the form above the newest-first list), and what is further down is
  reached with `scrollUntilVisible`.
- What the server answers (streams, `422`, redirects) is `vp test`'s to check, and a flow does not see console
  errors.

While you work, run the flows against the dev server you keep running, with no build. Their messages stay in the
dev server's data:

```sh
vp run flows:web                          # the web flows your changes touched
vp run flows:web live-updates             # one: tests/live-updates.yaml
vp run flows:web live-updates --watch     # that one now, and again whenever its file is saved
```

When a flow fails, its screenshots for each step are in `.dev/maestro/`.

## Only the flows a change touched

A flow is slow: it starts a browser or drives a phone. So each flow is a task of its own
(`flow:web:about`, `flow:ios:tabs`…, which `vite.config.ts` makes from the flow files), and
[Vite Task](https://viteplus.dev/guide/cache) keeps its pass together with the files that pass was made of. Until one
of those files changes, the pass is replayed, with its screenshots, in no time. `vp run flows:*` and `vp run test:*`
run every flow's task: after a change, that runs the flows the change can break, and no others.

| You change | Web flows that run again | Each phone app's |
|---|---|---|
| `src/sign-in.ts` | `otp-sign-in` | `otp-sign-in` |
| `routes/messages/new.tsx` | `standalone-form` | `send-message`, `empty-message` |
| `routes/about.tsx` | `about`, `turbo-drive`, `live-updates`: the three that open About | All six: an app loads every tab's page when it opens |
| `src/components/layout.tsx`, a Stimulus controller, `src/app.css` | All eight: every page has these | All six |
| Swift (`native/ios/App/`) | None | iOS's six, none of Android's |
| A path configuration (`public/configurations/`) | None | All six of both |
| `tests/about.yaml` | `about` | None |
| A guide page, `routes.test.tsx`, a page no flow opens | None | None |

Nobody lists a flow's files. Three things that are already there find them:

- **Void loads a route's file when a request first needs it**, and what that file imports with it.
- **Vite's dev server knows each file it handed out**, to the Worker and to the browser. While a flow runs, the
  server notes them (`flowTrace` in [`vite.config.ts`](../example/vite.config.ts)); the dev server and the test
  server are both Vite's, so both do.
- **Vite Task tracks the files a task reads.** When the flow has passed, its task
  ([`tasks/flow.ts`](../example/tasks/flow.ts)) reads the files the server noted, and with them the flow's file, the
  scripts it runs, the migrations, the settings (`vite.config.ts`, `void.config.ts`, `tsconfig.json`,
  `package-lock.json`, `mise.toml`, and `.env` when you have one) and, for a phone app's flow, the app's own code.
  Those are then the pass's inputs.

The flow itself runs in the command you ran (`vp run flows:web`, `vp run test:browser`…), which the flow's task asks
for it. Vite Task tracks every process a cached task starts, and on Linux Chrome does not start under that
("session not created: Chrome instance exited"): so a flow's task starts nothing, and reads.

A pass is kept for each server apart: one against your dev server says nothing of the test server, whose data is
empty. To see what would run, without running it, and to run everything whatever changed:

```sh
FLOWS_MODE=test vp run --dry-run flow:web    # each web flow: "cache hit", or the file that changed
vp run --no-cache test:browser               # every web flow
vp cache clean                               # forget every pass
```

A file that no flow's pass was made of is a page no flow checks: change it, and the dry run says nothing would run.

What to know:

- **The run stops at the first flow that fails.** Its pass is not kept, nor are the flows after it run: fix it and
  run again, which starts from that flow.
- **The browser's code is one bundle**, so a change to any controller runs every flow. So does a change to
  `vite.config.ts` or to the tasks that run the flows.
- **A phone app loads every tab when it opens**, so each of its flows is made of each tab's page: a change to one
  runs all of that app's flows. A page behind a tab runs the flows that open it.
- **The data is not a file.** A flow passes on whatever the server holds: it makes what it checks, and never
  counts on what another flow left.
- **A file saved while a flow runs** leaves that flow without a pass ("Changed while the flow ran"): it may have
  seen either version.
- **One flow at a time on a server.** A second run on the same server waits for the flow that is running ("Waiting
  for the flow…"). A run you stop gives its turn up at once.
- **Every flow from nothing is the slow case**: each flow starts Maestro for itself, which takes about 8 s in
  Chromium, 8 s on Android and 22 s on iOS before its first step. On a Mac, `vp run test:all` from nothing takes
  about 13 minutes (the 8 web flows 3 minutes, the 6 iOS flows 6 min 30 s and the 6 Android flows 3 min 20 s, each
  with its device's start); with nothing changed, under 10 seconds. One web flow takes 15 to 45 s, one phone flow 20 to
  65 s.

## Looking at the app from Claude Code

The app's [`.mcp.json`](../example/.mcp.json) starts Maestro's MCP server, with the Maestro in `mise.toml`. Claude
Code asks to allow it when it starts in the app's directory. Then Claude lists the devices, takes screenshots, reads
the screen and runs a step at a time on the web app (the `chromium` device), the iOS simulator and the Android
emulator: to find a selector, or write or fix a flow. To run whole flows it runs the tasks (`vp run flows:*`, `vp run
test:*`), which cost it nothing per step. The app's [`AGENTS.md`](../example/AGENTS.md) holds these rules for any
agent.

Claude works on the same code as you, in your checkout, so its changes show in your workspace as it saves them.
When it runs the app, it runs its own, in Vite's `agent` mode, with data of its own:

| | You | Claude | The test runs |
|---|---|---|---|
| Runs | `vp dev`, `vp run workspace` | `vp dev --mode agent`, and `--mode agent` after a task | `vp run test:*` |
| Dev server | `https://localhost:5173` | `https://localhost:5174` | `https://localhost:4173` |
| Data (Void's `persistTo`) | `.void/` | `.void/agent` | `.void/test`, emptied each run |
| Prebundled dependencies (Vite's `cacheDir`) | `node_modules/.vite` | `node_modules/.vite/agent` | `node_modules/.vite/test` |
| Phone apps on | the workspace's simulator and emulator | the "Hotwire Test" simulator and `hotwire-test` emulator | the same |

So you can both test and play at once: what Claude sends never shows in your messages, and its apps are on devices
you don't watch. A dev server whose prebundled dependencies another mode's server rebuilt answers every request with
"The file does not exist at node_modules/.vite/deps…", which is why each mode has its own. Its commands are yours with `--mode agent`, such as `vp run flows:web --mode agent`, never a step
of its own around them. Each port is strict, so a second dev server in the same mode fails rather than moving to
the next port, where the apps would not find it. Void's local database commands (`vp exec void db studio`, `seed`,
`push`) act on the data of the mode that last started a dev server or a build: start yours again before using them.

## In CI

[`.github/workflows/check.yml`](../example/.github/workflows/check.yml) runs on every pull request and on main, on a
Linux runner, in a few minutes. mise loads the tools from `mise.toml` (Node, Vite+, and for the flows Java, Maestro
and mkcert), then it runs what you run: `vp install --frozen-lockfile`, `vp run setup:certs`, and `vp run ci`, which
is `vp check`, `vp test`, `vp build` and `vp run test:browser`. When a flow fails, the run keeps `.dev/maestro/` as an
artifact. Every web flow runs there: a runner starts with no pass kept. Vite+ can
[restore them between runs](https://viteplus.dev/guide/github-actions-cache), which this workflow does not do.

The phone apps' flows are not in CI. They need a Mac: `vp run test:all` runs them after everything CI runs, so run it
before a pull request that changes the app, and say in the pull request what passed. A hosted runner cannot carry
them: a macOS one has 3 cores and 7 GB for the simulator, the build, the dev server and Maestro at once, and a Linux
one loses the emulator mid-run. A check that fails by itself teaches everyone to ignore it.
