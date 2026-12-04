---
name: hotwire
description: Use when building, changing or setting up a Hotwire app on Void (Vite+ on Cloudflare Workers) styled with daisyUI — adding a page, a form, a Turbo Frame, a Turbo Stream response, a live broadcast to other viewers, a Stimulus controller, sign-in, the phone apps' path configuration, tests, or running, checking and deploying the app. Says where each part goes and reads the guide's page for it; the turbo, stimulus and hotwire-native skills hold each library's own rules.
---

# Hotwire on Void

One way: the server renders HTML, Turbo and Stimulus run in the browser, and one Void app runs it all on
Cloudflare Workers. There is no client framework and no JSON API behind the pages. The pages are styled
with daisyUI classes, and the same HTML runs in the Hotwire Native phone apps.

## The guide

This skill is the rules. How each part works is the guide developers read, and its pages are files of this plugin:
read `${CLAUDE_PLUGIN_ROOT}/<page>` before changing that part.

| Part | Page |
|---|---|
| Creating an app, the commands, what is where, how a request goes through it | `getting-started.md` |
| A file in `routes/` for each address, the layout, Hono JSX, which file answers a request | `pages.md` |
| Forms: 303, 422, Turbo Stream answers, notices | `forms.md` |
| Frames | `frames.md` |
| Broadcasts (`void/live`, `<turbo-live-stream-source>`, refresh) | `live-updates.md` |
| Stimulus controllers | `stimulus.md` |
| daisyUI, Tailwind CSS 4, themes | `styling.md` |
| Signing in: email codes and passkeys (Better Auth, Void's email) | `sign-in.md` |
| The phone apps | `hotwire-native.md` |
| Tests, the flows, looking at the app, CI | `testing.md` |
| Deploying, and taking a deployment down | `deploying.md` |
| What each flow shows: its screenshots | `flows.md` |

The pages describe one app, [`example/`](https://github.com/joeblew999/hotwire-skills/tree/main/example). A path in a
page is a path in the app, and a link to `../example/<file>` is `<file>` in an app made from it: read the app's own
file before writing the same part. Each library's own rules are in its skill: **turbo**, **stimulus**,
**hotwire-native**, **void** (Void's CLI, bindings, D1, KV, auth) and **daisyui**.

## Starting an app

```sh
npx degit joeblew999/hotwire-skills/example my-app
cd my-app && mise install && vp install && vp dev     # https://hotwire.localhost:5173
```

The copy is a whole project: the app, its tests, its CI (`.github/workflows/check.yml`), and `AGENTS.md`, which holds
its commands and what a change must keep in step. Follow that file in the app. Rename the app in `package.json`.

## How the app is laid out

| File | What it is |
|---|---|
| `routes/` | Void's file routes, one file for each address: every page, form and frame, the live endpoint, JSON, downloads, webhooks. The path is the address (`index` is its folder, `[id]` a parameter), and the file exports `GET`, `POST`… made with `defineHandler`. A page's own HTML is in its file |
| `src/components/*.tsx` | What several pages use, as Hono JSX: renders to HTML on the server, never runs in the browser. `class`, custom elements, no keys |
| `src/components/layout.tsx`, `src/bundle.tsx` | The document, and the bundle's tags for its `<head>`, each with `data-turbo-track="reload"` (on a dev server Vite's client, the entry, and the entry's CSS in a `<style data-vite-dev-id>` so the first paint is styled; built, what Vite's manifest lists), plus the Turbo meta tags |
| `src/main.ssr.tsx` | `defineRender`, Void's renderer for a path that no file in `routes/` or `public/` answers: the "not found" page. With `src/main.client.ts` beside it, Void builds the browser's bundle |
| `src/turbo.tsx` | `Stream`, `acceptsStream`, `streamResponse`, `broadcast`, `frameRequest`, `isNative`, `refreshOrRedirect` |
| `src/main.client.ts`, `src/app.css` | The browser's bundle (Turbo, Stimulus, the live source element) and `@import "tailwindcss"; @plugin "daisyui";` |
| `src/controllers/` | `name_controller.ts` registers as `name`, `bridge/x_controller.ts` as `bridge--x` |
| `src/live.ts`, `routes/live.ts`, `src/live-stream-source.ts` | The `void/live` stream, its endpoint, and the element that hands broadcasts to Turbo |
| `src/routes.test.tsx` | Tests of the routes, each served on its file's address, run with `vp test`, with `void/db`, `void/live` and `void/auth` mocked |
| `auth.ts`, `src/email.ts` | Better Auth's email codes and passkeys; the code sent with `void/email` |
| `db/schema.ts`, `db/migrations/` | The tables, and the migrations `vp exec void db generate` writes from them. A dev server applies them to its own data when it starts; a deploy, to Cloudflare's |
| `db/seed.ts` | The data to start from, run by Void's `void db seed`: `vp run seed` for a dev server's data (it empties it first; `--mode agent` for an agent's), and each test run for its own |
| `middleware/01.bookmark.ts` | The D1 bookmark in a cookie (Void's recipe), so a page never shows data older than the request before it saw |
| `public/configurations/{ios,android}_v1.json` | Hotwire Native path configurations |
| `flows/` | Maestro flows: each written once, for the browser and both phone apps (`flows/parts/` holds what they share) |
| `vite.config.ts`, `tasks/` | Vite+ and Void's settings and the tasks (`vp run`); the tasks' code, in TypeScript |

Code that only routes use stays out of `routes/`, in `src/`: every file there is an address, but one whose name
starts with `_`. A path with no route and no file gets the "not found" page, or a plain `404` when it is under `/api`
or its last segment has a dot.

## Rules

**Pages and forms**

- A GET changes nothing; a form changes things. On success a form answers `303`, or, when `acceptsStream(c)`, with
  `<turbo-stream>` elements. With errors it answers `422` with the form rendered again. Turbo does not show a `200`
  HTML answer to a POST.
- The cheapest tool that works: Drive with a morphing refresh, then a frame, then a stream, then a Stimulus
  controller.
- One component per part, with a stable id. The page, the stream answer and the broadcast all render it with the
  same component.
- Broadcasts are Turbo Stream HTML published to a topic, and every topic is refused in `onSubscribe` until it is
  allowed.

**Styling**

- daisyUI first, colors from the theme, never `dark:`. Light or dark follows the device; a switch keeps its choice in
  a cookie, which the server puts on `<html data-theme>` and hands to the phone apps' bars through the "theme" bridge
  component (`src/theme.ts`, `layout.tsx`). Never a switch in CSS alone, which leaves the bars behind.
- System fonts only: Tailwind's default `font-sans`, never a web font. The phone apps' native bars use the system's,
  so the page matches them, and no page waits for a font.

**Data**

- Rows in D1 (`void/db`), read from replicas (`database.readReplication` in `void.config.ts`), and the bookmark in a
  cookie, which Turbo and the phone apps send with every visit, frame and form: no fetch wrapper.
- A stream answer that changes data replaces what shows the bookmark, as the layout is not rendered again.

**Sign-in**

- Sign-in is Void's auth and Void's email. `auth.ts` configures Better Auth (`void/auth`); its forms are Turbo forms
  in `routes/account/` and `routes/login.tsx`. Who is signed in: `getUser()` where anyone may ask, `signedIn(c)`
  where only a signed-in person may, `getAuth(c)` for Better Auth itself.
- `void/email` is imported from `src/` (Void scans `src/`, `routes/` and `middleware/`, never the root `auth.ts`),
  which `auth.ts` loads inside the hook. The sender is `email.from` in `void.config.ts`.
- On a dev server mail lands in Void's inbox (`/__void/inbox`), where the flows read the code (`flows/otp.js`): never
  a route that hands out codes. Codes are stored hashed.
- The forms call Better Auth's own routes (`getAuth(c).handler` on `/api/auth/…`, `authRoute` in `src/sign-in.ts`),
  passing on the cookie it sets: only those routes are rate-limited, and `getAuth(c).api` skips the limit.
- A form's redirect is a path read with `new URL` against the request and kept only on the same origin
  (`safeRedirect`).
- A passkey is checked by `flows/passkey.yaml`, in a browser and in both apps:
  the flow touches its device's reader (`flows/touch.js`, `tasks/reader.ts`), never a page with an authenticator
  of its own. The iOS app gets a passkey on a dev server because the server's name names the app, on port 443; the
  Android app because `vp run android` adds the example's test keeper of passkeys (`native/android/keeper`) for a
  name on this Mac, and only for one, and the dev server takes this Mac's debug key as the app's (`sign-in.md`).
- Only a tap asks for a passkey. Never start the browser's passkey autofill as a page loads
  (`autocomplete="… webauthn"`, `signIn.passkey({ autoFill: true })`): a tap must cancel that request first, and
  Safari on an iPhone then never opens its passkey sheet; under Turbo it outlives its page (`sign-in.md`).
- A page or a form for a signed-in person starts its handler with `const user = signedIn(c)` (`src/sign-in.ts`,
  Void's `requireAuth`): never `getUser()` and a redirect of its own, never `requireAuth(c)` alone, which answers
  `401`. A new route file is named open in `src/routes.test.tsx`, or it must redirect a signed-out visitor to
  `/login`. The page shows the way to signing in where the form would be. Never answer a page the phone apps open
  as a modal with a redirect to a historical location: answer with a page and a link to it (`routes/login.tsx`).
- The phone apps keep a page per tab, loaded when the app started. The layout's
  `<meta data-controller="bridge--session">` names whom each page is for, and the apps load their other tabs again
  when it is someone else (`SessionComponent.swift`, `SessionComponent.kt`; `hotwire-native.md`).
- A field a flow types into is named by its `aria-label` alone: no `id` with a space in it.
- An account is made by an email code alone, and a passkey is added signed in: never set the passkey plugin's
  `requireSession: false`, and never make a user in its hooks. The address is proven before anything is tied to it,
  and the code is the way back in. Keep `hooks.before` in `auth.ts`: a session must be fresh to add a passkey.
  What `auth.ts` answers is tested on the real Better Auth, in `src/auth.test.ts`. Better Auth's `testUtils` is that
  test's own (a signed-in account to start from): never in `auth.ts`, and never behind a route, local or deployed.
- The site shows the guide at `/guide` (`src/guide.ts`), read from GitHub's main branch: a page links another as a
  file beside it (`sign-in.md#passkeys`), never by a site address, so the link works on GitHub, in the plugin and
  on the site.
- "Delete account" is Better Auth's `/delete-user` behind `POST /account/delete`; the page asks first in its own
  frame, never in a dialog of the system's. What else an account owns is decided in `databaseHooks.user.delete`
  (`auth.ts`): its passkeys go, its messages stay without its name.
- The deployer's own address and sender come from the shell (`HOTWIRE_HOST`, `HOTWIRE_EMAIL_FROM`, read by
  `void.config.ts`): never write a domain of yours into the example. The sender is on a subdomain, set up once with
  `vp exec void email setup --platform cloudflare`; deploy with `--require-email` (`deploying.md`).
- An environment variable a task, `vite.config.ts`, `void.config.ts` or `env.ts` reads has a row in the table of
  variables in `getting-started.md`: add the row with the variable. A local value goes in `.env`; a deployed app's
  is a secret (`vp exec void secret put NAME`), as a deploy never uploads `.env`.
- After a deploy, check the deployed app with a flow that signs no one in: `HOTWIRE_URL=https://… vp run flows:web
  guide`. A deployed app sends real email: never run a flow that asks for a code against it (the task refuses),
  and sign in there yourself. The Android test keeper is for a name on this Mac only: never make it a deployed
  app's keeper.
- A signed-in page follows `user:<id>`, and the live connection is opened again when `<meta name="live-owner">`
  changes, as Void ties a connection to whoever opened it. Never show a user's email address on a public page or
  topic.

**Tests**

- Every route has a test in `src/routes.test.tsx`: its status, content type and body, for a browser and for the phone
  apps.
- What the browser and the phone apps do has one Maestro flow in `flows/` (`appId: ${APP}`), which runs in all
  three, with a `takeScreenshot` where it checks. The pages are the same HTML, so a step on the page is written
  once. Only what the apps draw themselves (bars, tabs, native buttons, sheets, alerts) is a step under
  `runFlow: when:` (`platform: Web`, `platform: iOS`, `platform: Android`, or
  `true: ${maestro.platform != 'web'}` for both apps). Never a second file for a platform.
- A field is found by its `aria-label` through `flows/parts/field.yaml` (its `id` in a browser, its text in the
  apps), and typed into through `flows/parts/type.yaml`. Text matches the whole text ignoring case, and a
  checkbox's state cannot be read: show state as text, and hide (not fade) what is off. A placeholder is not read
  on Android: check a form emptied by where its message is (`below:`). Wait for what shows, never on a timer.
- Each flow is a task that Vite Task replays until a file its pages are made of changes: after a change, run all of
  a platform's flows (`vp run flows:web`), and only those the change touched run; a name after it runs that flow
  alone (`vp run flows:web about`). A flow never counts on data another flow left: a test run's data starts from
  `db/seed.ts`.
- CI runs `vp run ci`, on Linux. The flows run in the phone apps on a Mac, never in CI: `vp run test:all` before a
  pull request.

**Tools**

- mise loads the tools, Vite+ does the rest, never wrangler. `mise.toml` holds the tools only; every command is `vp`,
  and the app's own are tasks in `vite.config.ts` (`run.tasks`), their code TypeScript in `tasks/`, never shell
  scripts. A maintained Vite plugin comes before writing one. Vite+'s docs for agents:
  https://viteplus.dev/llms-full.txt.
- Separate data is a Vite mode. One checkout, one code; each mode has its own data (Void's `persistTo`), Vite cache,
  strict port and devices: `development` (5173, `.void/`), `agent` for an agent beside the developer (`--mode agent`,
  5174, `.void/agent`), `test` for the test runs (4173, `.void/test`). `testing.md` has the table. Never
  `vp exec void db seed` or `reset`: they empty whichever mode's data the config was last read for. `vp run seed`
  checks first.

## Where things go

| To add | Write | Check |
|---|---|---|
| A page | `routes/<path>.tsx`: `export const GET = defineHandler((c) => c.html(<Layout c={c} title="…">…</Layout>))`, its HTML under the handler, what other pages use too in `src/components/` | A test; `curl`; Drive keeps a `window` mark when you follow a link to it |
| A top-level page | Its entry in `src/components/nav.tsx` (the navbar on wide screens, the dock on phones, the current one marked by the server), and a tab in both apps (`SceneDelegate.swift`, `MainActivity.kt`) | The navbar test in `src/routes.test.tsx`; `flows/navigation.yaml` |
| A form | `export const POST` in the file of its address: `streamResponse(c, …)` when `acceptsStream(c)`, else `c.redirect(url, 303)`; `422` on errors | A test of each answer |
| A part that loads by itself | `<turbo-frame id src loading="lazy">`; its route answers the frame alone when `frameRequest(c) === id` | A test with the `Turbo-Frame` header |
| Live updates | `<turbo-live-stream-source topic>` in the page, `broadcast(topic, <Stream …/>)` after the write, the topic allowed in `onSubscribe` | A flow: another browser's post (`flows/send.js`) shows once (`flows/live-updates.yaml`) |
| Browser behavior | `src/controllers/name_controller.ts` | Survives following a link and coming back |
| What only the apps do | Path configuration, `isNative(c)`, a bridge component: joemasilotti/bridge-components' first (`src/controllers/index.ts`), your own only for what it lacks | A test with the apps' user agent; steps for the apps in the page's flow (`runFlow: when:`) |
| A notice after a form | `leaveNotice(c, text)` before the redirect, `takeNotice(c)` in the page it goes to; in a stream, `<Notice>` into `#notices` | A test of the cookie; the flow asserts the text (a native toast in the apps) |
| A table | `db/schema.ts`, then `vp exec void db generate`; queries with `db` from `void/db` | A test with `void/db` mocked; the dev server logs "Applied 1 migration(s)" when it starts |
| A page for signed-in users | `const user = signedIn(c)` (`src/sign-in.ts`) as the handler's first line; the way to signing in on the page that links it; a change to `auth.ts`'s plugins, then `vp exec void db generate` | `src/routes.test.tsx` asks it signed out (every address is open or guarded); a flow signs in with `parts/writer.yaml` or `parts/sign-in.yaml`, as `flows/new-message.yaml` does |
| An email | A function in `src/email.ts` with `sendEmail`; on a dev server it lands in Void's inbox | A flow that reads it there with Void's token (`flows/otp.js`) |
| JSON, a download, a webhook | A file in `routes/` with `defineHandler` | `curl` |

## Commands

In the app's directory, after `mise install` and `vp install` once. `getting-started.md` has them all, and the app's
`AGENTS.md` says which a change needs.

| Command | Does |
|---|---|
| `vp dev` | The dev server, https://hotwire.localhost:5173, on Cloudflare's runtime. An agent beside a developer: `vp dev --mode agent` (https://agent.hotwire.localhost:5174) |
| `vp run workspace` | The developer's: the dev server, the web app and both phone apps side by side. A server-code change morphs every open page; a saved controller is swapped in place |
| `vp check`, `vp test`, `vp build` | Formatting, lint and types; the routes' tests, in Node; the production build |
| `vp run test:web` | The flows in `flows/`, in Chromium, against a test server with data of its own: those a change touched since their last pass. `test:ios` and `test:android` run the same flows in the apps, on a Mac |
| `vp run flows:web`, `flows:ios`, `flows:android` | The flows a change touched, against the running dev server, with no build |
| `vp run ci` | What CI runs: check, test, build, test:web, headless. Every other flows or test run shows in its windows unless `--headless` follows the task's name |
| `vp run test:all` | Everything, on a Mac, before a pull request: `ci`, then the same flows in both phone apps |
| `vp run deploy --platform cloudflare` | Deploys; writes `void.lock.json`, which an app commits. `vp exec cf workers delete <name> --force` takes it down |
