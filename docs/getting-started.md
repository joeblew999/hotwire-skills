# Getting started

You need [mise](https://mise.jdx.dev). It loads the tools, and Vite+ (`vp`) does everything else: install, dev
server, checks, tests, builds, and the app's other tasks.

## Create an app

Copy the example into a new directory and install it:

```sh
npx degit joeblew999/hotwire-skills/example my-app
cd my-app
mise install    # the tools in mise.toml: Node, Vite+, mkcert, and the phone apps' tools
vp install      # the npm packages
vp dev
```

Open https://hotwire.localhost:5173: a name under `.localhost` is your own machine to a browser, with nothing to set
up. The dev server runs your app on Cloudflare's own runtime, with local KV, D1 and Durable
Objects, so what works here works when deployed. It serves https with a certificate from
[mkcert](https://github.com/FiloSottile/mkcert)'s local CA, which `vite.config.ts` makes the first time; `vp run
setup:certs` makes your browsers trust that CA (it asks for your password once). Change a file and the page updates
by itself.

Rename the app in `package.json` (`"name"`). That name becomes the Worker's name on Cloudflare.

The copy is a whole project. It brings its tests, its CI (`.github/workflows/check.yml`, which GitHub runs once the
app is a repository of its own), and the rules an AI agent works by in it (`AGENTS.md`, `.claude/settings.json`,
which names the stack's Claude Code plugins for `vp run setup` to install, and `.mcp.json` for
[looking at the app](testing.md#looking-at-the-app-from-claude-code)).

## The commands

| Command | Does |
|---|---|
| `vp dev` | Runs the app locally |
| `vp check` | Checks formatting, lint and types (`vp check --fix` formats) |
| `vp test` | Tests the server's answers, in a second ([Testing](testing.md)) |
| `vp build` | Builds for production |
| `vp preview` | Serves the production build locally, with `BETTER_AUTH_SECRET` in `.env` for sign-in ([Signing in](sign-in.md)) |
| `vp run deploy --platform cloudflare` | Deploys to your Cloudflare account ([Deploying](deploying.md)) |

mise puts `vp` on your PATH, the version in `mise.toml`, and it hands over to the project's own `vite-plus`.

The app's other commands are tasks in `vite.config.ts` (`run.tasks`), and `vp run` lists them:

| Task | Does |
|---|---|
| `vp run setup` | Once: the git hook that checks staged files before each commit (`vp staged`), mkcert's CA trusted, the stack's Claude Code plugins installed for the folder (`setup:claude`, which brings them up to date when run again; a project's `.claude/settings.json` alone installs none, and without Claude Code it does nothing), and the first messages ([`db/seed.ts`](../example/db/seed.ts)) where there is no data yet. What only the phone apps need is installed the first time an app is asked for: Xcode's iOS before the iOS app's first build, the Android SDK before the Android app's (`setup:ios`, `setup:android`, which the builds depend on) |
| `vp run stop` | What runs, stopped: every mode's dev server, simulator and emulator, and the workspace's web window. With `--mode agent`, only the agent's |
| `vp run teardown` | Setup's opposite: all that stopped, then every mode's simulator and emulator deleted with all they hold, the local data, `.dev/` and the apps' builds removed, the commit hook turned off, the Claude Code plugins uninstalled from the folder. Each part runs alone (`teardown:ios`, `teardown:android`, `teardown:data`, `teardown:hooks`, `teardown:claude`), and `--dry-run` after any says what would go. It leaves what other projects on your Mac may use, and names the command for each: `vp run teardown:certs` (mkcert's CA no longer trusted), `vp run teardown:sdk` (the Android SDK packages) and `claude plugin marketplace remove` (the plugins' marketplaces) |
| `vp run seed` | Your local data emptied and started again from `db/seed.ts`, by Void's own `void db seed`, with the dev server stopped. Accounts go too: an account is made by signing in |
| `vp run workspace` | The dev server, the web app and both phone apps side by side; a change to a page shows in all three by itself ([Hotwire Native](hotwire-native.md)) |
| `vp run test:web` | The Maestro flows (`flows/`) for Turbo, Stimulus, live updates and signing in, in Chromium, against a test server with data of its own: those a change touched ([Testing](testing.md#only-the-flows-a-change-touched)). `test:ios` and `test:android` run them in the phone apps |
| `vp run ci` | What CI runs: `vp check`, `vp test`, `vp build` and `vp run test:web --headless` |
| `vp run test:all` | Everything, on a Mac, before a pull request: what CI runs, then the same flows in both phone apps (`test:ios`, `test:android`) |
| `vp run flows:web`, `flows:ios`, `flows:android` | The flows your changes touched, against the dev server you keep running, with no build. Every run shows, in a Chrome window, the simulator and the emulator; `--headless` after the name hides it, here and on `test:*` |
| `vp run record` | A video of each flow in both phone apps, in `.dev/videos/` |

The tasks' code is TypeScript in `tasks/`, and what they make is in `.dev/`, which git ignores.

## The variables

Running the app locally needs none. These are the environment variables the commands and the app read; a new one
gets a row here.

| Variable | For | Set by |
|---|---|---|
| `HOTWIRE_URL` | A deployed app's address, for the flows and for the tasks that build the phone apps ([Deploying](deploying.md#checking-the-deployed-app)) | You, in front of `vp run flows:*`, `vp run ios` and `vp run android` |
| `HOTWIRE_HOST`, `HOTWIRE_EMAIL_FROM` | A deployed app's own domain, and who its email is from, which `void.config.ts` reads ([Deploying](deploying.md#your-own-domain)) | You, in front of `vp run deploy` and `vp exec void email …`, or written in `void.config.ts` in their place |
| `APPLE_TEAM_ID`, `ANDROID_SHA256_FINGERPRINT` | The app's own (`env.ts`): the team and the certificate that sign the phone apps, which a passkey's domain names ([Signing in](sign-in.md#passkeys)) | No one locally: `env.ts` has a placeholder team, and a dev server takes the debug certificate. For a deployed app, `vp exec void secret put NAME` ([Deploying](deploying.md#checking-the-deployed-app)) |
| `BETTER_AUTH_SECRET` | The secret that signs sessions | Void: a dev server has its own, and a deploy makes one. You, in `.env`, only for `vp preview` ([Signing in](sign-in.md#what-breaks)) |
| `FLOWS_MODE` | The mode whose passes a dry run shows: `FLOWS_MODE=test vp run --dry-run flow:web` ([Testing](testing.md#only-the-flows-a-change-touched)) | You, in front of the dry run; the tasks, for the flows they run |
| `TRUST_STORES` | mkcert's own: the stores `vp run setup` trusts its CA in (`system`, `java`, `nss`) | You, to limit them; all it finds without |
| `FLOWS_RUNNER` | Where the command that runs the flows answers each flow's task | The tasks |
| `VOID_REMOTE`, `CLOUDFLARE_CF_FETCH_ENABLED` | Local data, and a fixed place in the footer, in the agent's and the tests' modes ([Testing](testing.md#looking-at-the-app-from-claude-code)) | `vite.config.ts` |
| `ANDROID_HOME` | The Android SDK | mise |
| `VITEST` | Tells `vite.config.ts` that a test is running | Vitest |

A local value goes in `.env`, which git ignores, and the shell's wins over it. A deploy never uploads `.env`: a
deployed app's values are Void's secrets (`vp exec void secret put NAME`), or its own defaults in `env.ts`.

## What is where

```
routes/                one file for each address: its path is the address, and it exports GET, POST…
  index.tsx              /                the messages
  messages/              /messages        the form's POST; new.tsx, the form on its own page
  stats.tsx              /stats           a frame's own page
  about.tsx, theme.ts    /about, /theme   a plain page, and the form that sets its appearance
  login.tsx, account/    signing in, the account and its passkeys
  guide/                 /guide           this guide, on the site
  *_historical_location.ts   where a form's answer sends the phone apps
  live.ts                the live stream's endpoint
  .well-known/           the files that tie the domain to the phone apps, for their passkeys
src/                   what the routes share, and the browser's code
  components/          HTML that several pages use, as Hono JSX: the layout, the navigation, a message, the account
  turbo.tsx            what Turbo needs from the server, written once
  bundle.tsx           the browser bundle's tags, for the layout's <head>
  main.ssr.tsx         Void's renderer, for an address no route answers: the "not found" page
  main.client.ts       the browser's bundle: Turbo, Stimulus, the CSS
  app.css              Tailwind CSS and daisyUI
  controllers/         Stimulus controllers, one file each; index.ts registers them, and joemasilotti/bridge-components'
  cookies.ts, notice.ts  the app's cookies, and the notice a form leaves for the next page
  theme.ts             the appearance chosen on the About page, from its cookie
  live.ts              the live stream that broadcasts go through
  guide.ts             the guide's pages, read on GitHub and made HTML
  live-stream-source.ts  the element that hands broadcasts to Turbo
  messages.ts          the example's data: messages, rows in D1
  sign-in.ts, passkeys.tsx  what the sign-in forms, and the passkeys' routes, share
  email.ts             the email the app sends (the sign-in code), with Void's email
  auth-client.ts       Better Auth in the browser, for passkeys
  routes.test.tsx      the server tests
  auth.test.ts         auth.ts on the real Better Auth: an account by a code, a passkey added to it
flows/                 the Maestro flows: each written once, for the browser and both phone apps
native/                the iOS and Android apps, and a test keeper of passkeys for the Android emulator
tasks/                 the code of the tasks in vite.config.ts (vp run), in TypeScript
mise.toml              the tools (Node, Vite+, mkcert, Java, XcodeGen, Maestro, Android's), and nothing else
auth.ts                sign-in: Better Auth's email codes and passkeys (Signing in)
env.ts                 the environment variables the app reads
middleware/            what runs before every request: the D1 bookmark cookie
db/                    the tables (schema.ts), their migrations, and the data to start from (seed.ts)
public/                static files, served as they are (path configurations, favicon)
vite.config.ts         Vite+ and Void: the plugins, the checks, the tests, and the tasks (`vp run`)
void.config.ts         Worker settings, and the sender of the app's email
AGENTS.md              the rules an AI agent works by in the app: its commands, and what a change must keep in step
.claude/settings.json  the stack's Claude Code plugins, which `vp run setup` installs, and their marketplaces, kept current
.mcp.json              Maestro's MCP server, for an agent to look at the running app
.github/workflows/     CI: check.yml runs `vp run ci` on every pull request
```

The folders are Void's own ([its project structure](https://void.cloud/reference/structure)): `routes/`,
`middleware/`, `db/` and `public/` mean what they mean in any Void app, and `src/` is yours.

## How a request goes through the app

1. Void looks for a file in `routes/` for the path: `routes/about.tsx` answers `/about`, and
   `routes/messages/index.tsx` answers `/messages`. It calls the handler the file exports for the request's method,
   `GET` or `POST`.
2. The handler renders a page, answers a form, or answers a frame, always with HTML. Who is signed in comes from
   `void/auth`: `getUser()` where anyone may ask, and `getAuth(c)` for Better Auth itself. A page for a signed-in
   person starts with `signedIn(c)` ([Signing in](sign-in.md#a-page-for-a-signed-in-person)).
3. A path with no route gets the file of its name in `public/` (`public/favicon.svg` answers `/favicon.svg`). One
   with neither goes to `src/main.ssr.tsx`, Void's own renderer, which answers "not found":

   ```tsx
   export default defineRender((c) => notFound(c));
   ```

4. In the browser, Turbo takes over links and forms. It fetches the next page and swaps the body instead of
   reloading, applies stream answers, and loads frames.

Read [Pages](pages.md) next.

## Adding Hotwire to an existing Void app

1. `vp add @hotwired/turbo @hotwired/stimulus stimulus-vite-helpers hono` and
   `vp add -D tailwindcss @tailwindcss/vite daisyui @types/hotwired__turbo vite-plugin-stimulus-hmr`.
2. In `vite.config.ts`, add `oxc: { jsx: { runtime: "automatic", importSource: "hono/jsx" } }` and the
   `tailwindcss()` and `stimulusHMR()` (from `vite-plugin-stimulus-hmr`) plugins. In `tsconfig.json`, set `"jsx": "react-jsx"` and `"jsxImportSource": "hono/jsx"`.
3. Copy `src/main.ssr.tsx`, `src/main.client.ts`, `src/bundle.tsx`, `src/turbo.tsx` and `src/components/` from the
   example, and write your pages in `routes/`. Void needs both `main.ssr` and `main.client`, or neither: with both
   it builds the browser's bundle.
