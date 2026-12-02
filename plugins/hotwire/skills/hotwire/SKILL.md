---
name: hotwire
description: Use when building, changing or setting up a Hotwire app on Void (Vite+ on Cloudflare Workers) styled with daisyUI — adding a page, a form, a Turbo Frame, a Turbo Stream response, a live broadcast to other viewers, a Stimulus controller, the phone apps' path configuration, tests, or running, checking and deploying the app. Says where each part goes; the turbo, stimulus and hotwire-native skills hold each library's own rules.
---

# Hotwire on Void

One way: the server renders HTML, Turbo and Stimulus run in the browser, and one Void app runs it all on
Cloudflare Workers. There is no client framework and no JSON API behind the pages. The pages are styled
with daisyUI classes, and the same HTML runs in the Hotwire Native phone apps.

This skill is the rules. How each part works is the guide that developers read too, so read the page before
changing that part. Each page is Markdown at
`https://raw.githubusercontent.com/joeblew999/hotwire-skills/main/docs/<page>`:

| Part | Page |
|---|---|
| Creating an app, the commands, how a request goes through it | `01-getting-started.md` |
| The router, the layout, Hono JSX, which requests reach the router | `02-pages.md` |
| Forms: 303, 422, Turbo Stream answers | `03-forms.md` |
| Frames | `04-frames.md` |
| Broadcasts (`void/live`, `<turbo-live-stream-source>`, refresh) | `05-live-updates.md` |
| Stimulus controllers | `06-stimulus.md` |
| daisyUI, Tailwind CSS 4, themes | `07-styling.md` |
| The phone apps | `08-hotwire-native.md` |
| Tests | `09-testing.md` |
| Deploying, and taking a deployment down | `10-deploying.md` |
| The flows' screenshots and videos, of the web app and both phone apps | `11-flows.md` |
| Signing in: email codes and passkeys (Better Auth, Void's email) | `12-sign-in.md` |

The app they describe is [`example/`](https://github.com/joeblew999/hotwire-skills/tree/main/example); read
its file before writing the same part. Each library's own rules are in its skill: **turbo**, **stimulus**,
**hotwire-native**, **void** (Void's CLI, bindings, D1, KV, auth) and **daisyui**.

## How the app is laid out

| File | What it is |
|---|---|
| `src/main.ssr.tsx` | `defineRender((c, tags) => app.fetch(c.req.raw, { ...c.env, tags, __voidAuth: c.get("__voidAuth"), user: c.get("user") ?? null, session: c.get("session") ?? null }, c.executionCtx))`: the bundle's tags and Void's auth state, which `getAuth(c)` reads in the router. Every request that no file in `routes/` or `public/` answers comes here, whatever its method |
| `src/app.tsx` | One Hono router for every page, form and frame |
| `src/views/*.tsx` | Hono JSX: renders to HTML on the server, never runs in the browser. `class`, custom elements, no keys |
| `src/views/layout.tsx` | The document. The bundle's tags go in `<head>` with `data-turbo-track="reload"`, plus the Turbo meta tags |
| `src/turbo.tsx` | `Stream`, `acceptsStream`, `streamResponse`, `broadcast`, `frameRequest`, `isNative`, `refreshOrRedirect` |
| `src/main.client.ts`, `src/app.css` | The browser bundle (Turbo, Stimulus, the live source element) and `@import "tailwindcss"; @plugin "daisyui";` |
| `src/controllers/` | `name_controller.ts` registers as `name`, `bridge/x_controller.ts` as `bridge--x` |
| `src/live.ts`, `routes/live.ts`, `src/live-stream-source.ts` | The `void/live` stream, its endpoint, and the element that hands broadcasts to Turbo |
| `src/app.test.tsx` | Tests of the router, run with `vp test`, with `void/db`, `void/live` and `void/auth` mocked |
| `auth.ts`, `src/email.ts` | Better Auth's email codes and passkeys; the code sent with `void/email` from `src/`, where Void looks for it |
| `src/views/account.tsx`, `src/controllers/bridge/passkey_controller.ts` | The sign-in and passkey views; the passkey controller, WebAuthn in a browser and a bridge component in the apps |
| `db/schema.ts`, `db/migrations/` | The tables, and the migrations `vp exec void db generate` writes from them. Each dev server applies them to its own data when it starts; a deploy, to Cloudflare's |
| `middleware/01.bookmark.ts` | The D1 bookmark in a cookie (Void's recipe), so a page never shows data older than the request before it saw |
| `src/views/edge.tsx` | The footer: the data center that answered (`request.cf`) and the page's D1 bookmark |
| `routes/` | Only what Void must own: the live endpoint, WebSocket rooms, JSON, downloads, webhooks. Never a page (no asset tags there) |
| `public/configurations/{ios,android}_v1.json` | Hotwire Native path configurations |

Paths under `/api`, paths whose last segment has a dot, and requests whose `Sec-Fetch-Dest` is neither
`document` nor `empty` are only ever served as static files: never give a page such a path.

## Rules

- **A GET changes nothing; a form changes things.** On success a form answers `303`, or, when
  `acceptsStream(c)`, with `<turbo-stream>` elements. With errors it answers `422` with the form rendered
  again. Turbo does not show a `200` HTML answer to a POST.
- **The cheapest tool that works:** Drive with a morphing refresh, then a frame, then a stream, then a
  Stimulus controller.
- **One component per part, with a stable id.** The page, the stream answer and the broadcast all render it
  with the same component.
- **Broadcasts are Turbo Stream HTML published to a topic,** and every topic is refused in `onSubscribe`
  until it is allowed.
- **daisyUI first,** colors from the theme, never `dark:`. Light or dark follows the device; a switch keeps its
  choice in a cookie, which the server puts on `<html data-theme>` and hands to the phone apps' bars through the
  "theme" bridge component (`src/theme.ts`, `layout.tsx`): never a switch in CSS alone, which leaves the bars behind.
- **System fonts only:** Tailwind's default `font-sans`, never a web font. The phone apps' native bars use the
  system's, so the page matches them, and no page waits for a font.
- **Rows in D1** (`void/db`), read from replicas (`database.readReplication` in `void.config.ts`), and the bookmark
  in a cookie, which Turbo and the phone apps send with every visit, frame and form: no fetch wrapper. A stream
  answer that changes data replaces what shows the bookmark, as the layout is not rendered again.
- **Sign-in is Void's auth and Void's email.** `auth.ts` configures Better Auth (`void/auth`); its forms are Turbo
  forms in `src/app.tsx`. `void/email` is imported from `src/` (Void scans `src/`, `routes/`, `middleware/`, never the
  root `auth.ts`), which `auth.ts` loads inside the hook, and the sender is `email.from` in `void.config.ts`. On a dev
  server mail lands in Void's inbox (`/__void/inbox`), where the flows read the code (`tests/otp.js`): never a route
  that hands out codes. Codes are stored hashed. A signed-in page follows `user:<id>`, and the live connection is
  opened again when `<meta name="live-owner">` changes, as Void ties a connection to whoever opened it.
- **Sign-in forms call Better Auth's routes** (`getAuth(c).handler` on `/api/auth/…`, `authRoute` in `src/app.tsx`),
  passing on the cookie it sets: only those routes are rate-limited, and `getAuth(c).api` skips the limit. A form's
  redirect is a path read with `new URL` against the request and kept only on the same origin (`safeRedirect`). Never
  show a user's email address on a public page or topic.
- **Every route has a test** in `src/app.test.tsx`: its status, content type and body for a browser and for
  the phone apps.
- **What the browser does has a Maestro flow** in `tests/` (`url: ${APP_URL}`), as the phone apps' do in
  `native/flows/`, with a `takeScreenshot` where it checks, which `11-flows.md` shows from the `docs-media` release,
  with the flow's video (`vp run docs:publish`; never in git; `vp run docs:check` in CI). On the web a field's `aria-label` is its `id`, text matches the whole text ignoring case, and
  a checkbox's state cannot be read: show state as text, and hide (not fade) what is off. Wait for what shows,
  never on a timer.
- **mise loads the tools, Vite+ does the rest,** never wrangler. `mise.toml` holds the tools only (Node, `vp`,
  mkcert, and the phone apps' tools); every command is `vp`, and the app's own are tasks in `vite.config.ts`
  (`run.tasks`: cached by Vite Task on their inputs and arguments where files alone decide the result, such as the
  phone apps' builds and the browser tests; `cache: false` where devices or a running server do, as only an
  uncached task gets the whole environment), their code TypeScript in `tasks/`. A maintained Vite plugin comes before writing one. Vite+'s docs
  for agents are https://viteplus.dev/llms-full.txt.
- **Separate data is a Vite mode.** One checkout, one code; each mode has its own data (Void's `persistTo`), Vite
  cache (`cacheDir`: a shared one breaks the other mode's running server), port and devices: `development` (`.void/`, 5173), `agent` for an agent beside the developer (`--mode agent`,
  `.void/agent`, 5174), `test` for the test runs (`.void/test`, 4173). `VOID_REMOTE=0` keeps the agent's and the tests'
  modes local whatever `void.config.ts` says. Ports are strict, so a second server in a mode fails instead of
  moving.

## Where things go

| To add | Write | Check |
|---|---|---|
| A page | `app.get(path, (c) => c.html(<Layout c={c} title="…">…</Layout>))`, with its view in `src/views/` | A test; `curl`; Drive keeps a `window` mark when you follow a link to it |
| A top-level page | Its entry in `src/views/nav.tsx` (the navbar on wide screens, the dock on phones, the current one marked by the server), and a tab in both apps (`SceneDelegate.swift`, `MainActivity.kt`) | The navbar test in `src/app.test.tsx`; `native/flows/tabs.yaml` |
| A form | `app.post`: `streamResponse(c, …)` when `acceptsStream(c)`, else `c.redirect(url, 303)`; `422` on errors | A test of each answer |
| A part that loads by itself | `<turbo-frame id src loading="lazy">`; its route answers the frame alone when `frameRequest(c) === id` | A test with the `Turbo-Frame` header |
| Live updates | `<turbo-live-stream-source topic>` in the page, `broadcast(topic, <Stream …/>)` after the write, the topic allowed in `onSubscribe` | A web flow: another browser's post (`tests/send.js`) shows once (`tests/live-updates.yaml`) |
| Browser behavior | `src/controllers/name_controller.ts` | Survives following a link and coming back |
| What only the apps do | Path configuration, `isNative(c)`, a bridge component: joemasilotti/bridge-components' first (`src/controllers/index.ts`, `08-hotwire-native.md`), your own only for what it lacks | A test with the apps' user agent; a flow in `native/flows/` |
| A notice after a form | `leaveNotice(c, text)` before the redirect, `takeNotice(c)` in the page it goes to; in a stream, `<Notice>` into `#notices` | A test of the cookie; the flow asserts the text (a native toast in the apps) |
| A table | `db/schema.ts`, then `vp exec void db generate`; queries with `db` from `void/db` | A test with `void/db` mocked; the dev server logs "Applied 1 migration(s)" when it starts |
| A page for signed-in users | `requireAuth(c, { throwRedirect: "/account" })` from `void/auth`; a change to `auth.ts`'s plugins, then `vp exec void db generate` | A test with `void/auth` mocked; `tests/otp-sign-in.yaml` signs in |
| An email | A function in `src/email.ts` with `sendEmail`; on a dev server it lands in Void's inbox | A flow that reads it there with Void's token (`tests/otp.js`) |
| JSON, a download, a webhook | A file in `routes/` with `defineHandler` | `curl` |

## Commands

`mise install` then `vp install` once. `vp run workspace` (the dev server, the web app and both phone apps side by
side; a server-code change morphs every open page by itself, `hotwireRefresh` in vite.config.ts, and a saved
controller is swapped in place, `vite-plugin-stimulus-hmr`), `vp dev` (https://localhost:5173, with the mkcert
certificate vite.config.ts makes), `vp check` (formatting, lint and types), `vp test` (the router, in Node), `vp run
test:browser` (the flows in `tests/`, in Chromium, against a Void dev server in Vite's test mode, on 4173, whose Void
data is `.void/test` and whose inbox the sign-in flow reads; `vp build` checks the production build; `vp run
flows:web` runs them against the dev server), `vp build`, `vp run deploy --platform cloudflare` (writes
`void.lock.json`: commit it in an app), and `vp exec cf workers delete <name> --force` to take a deployment down. `vp
run` lists the tasks; `vp run docs:publish` (every test and a video of each flow, onto the `docs-media` release the guide shows). A git hook runs `vp
staged` before each commit (`vp run setup:hooks`). CI (`.github/workflows/check.yml`) runs the same commands after mise loads the tools.
