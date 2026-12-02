---
name: hotwire
description: Use when building, changing or setting up a Hotwire app on Void (Vite+ on Cloudflare Workers) styled with daisyUI — adding a page, a form, a Turbo Frame, a Turbo Stream response, a live broadcast to other viewers, a Stimulus controller, the phone apps' path configuration, or running, checking and deploying the app. Says where each part goes; the turbo, stimulus and hotwire-native skills hold each library's own rules.
---

# Hotwire on Void

One way: the server renders HTML, Turbo and Stimulus run in the browser, and one Void app runs it all on
Cloudflare Workers. There is no client framework and no JSON API behind the pages. The pages are styled
with daisyUI classes, and the same HTML runs in the Hotwire Native phone apps.

The working app this skill describes is
[`example/`](https://github.com/joeblew999/hotwire-skills/tree/main/example). Every rule here has been run
there. Read its file before writing the same part.

Each library's own rules are in its skill: **turbo** (Drive, forms, frames, streams, refreshes),
**stimulus** (controllers), **hotwire-native** (the phone apps), **void** (Void's CLI, bindings, D1, KV,
auth, deploy) and **daisyui** (components, themes).

## How the app is laid out

| File | What it is |
|---|---|
| `src/main.ssr.tsx` | `export default defineRender((c, tags) => app.fetch(c.req.raw, { ...c.env, tags }, c.executionCtx))`. Void's custom SSR entry: every request that no file in `routes/` or `public/` answers comes here, whatever its method, with the browser bundle's tags |
| `src/app.tsx` | One Hono router (`new Hono<{ Bindings: { tags: RenderAssetTags } }>()`) for every page, form and frame. `app.get`, `app.post`, `app.notFound` |
| `src/views/*.tsx` | Hono JSX components. They render to an HTML string on the server and never run in the browser |
| `src/views/layout.tsx` | The document. It puts `tags.css + tags.preloads + tags.body` in `<head>` with `data-turbo-track="reload"`, plus the Turbo meta tags |
| `src/turbo.tsx` | What Turbo needs from a server: `Stream`, `acceptsStream`, `streamResponse`, `broadcast`, `frameRequest`, `isNative`, `refreshOrRedirect` |
| `src/main.client.ts` | The browser bundle: `@hotwired/turbo`, `./app.css`, `./controllers/index.ts`, `./live-stream-source.ts`. Vite+ builds it |
| `src/app.css` | `@import "tailwindcss"; @plugin "daisyui";`, plus only what classes cannot say |
| `src/controllers/` | Stimulus controllers. `name_controller.ts` registers as `name`, and `bridge/x_controller.ts` as `bridge--x` (`controllers/index.ts`, via `import.meta.glob`) |
| `src/live.ts`, `routes/live.ts`, `src/live-stream-source.ts` | Broadcasts: a `void/live` stream, its endpoint, and the `<turbo-live-stream-source topic>` element that hands what arrives to Turbo |
| `routes/` | Only what Void must own: the live endpoint, WebSocket rooms, JSON for other clients, downloads, webhooks |
| `public/configurations/{ios,android}_v1.json` | Hotwire Native path configurations, served as static files |
| `vite.config.ts` | `oxc: { jsx: { runtime: "automatic", importSource: "hono/jsx" } }`, `plugins: [voidPlugin(), tailwindcss()]`, and the lint rules `react/no-unknown-property` and `react/jsx-key` off, because Hono's JSX writes HTML (`class`, custom elements, no keys) |

How Void routes a request (void 1.12, `node_modules/void/dist/runtime/routing`): a file in `routes/` comes
first, then `public/`. Everything else goes to `src/main.ssr.tsx`, with three exceptions that are only ever
served as static files: paths under `/api`, paths whose last segment has a dot (`/report.csv`), and requests
whose `Sec-Fetch-Dest` is neither `document` nor `empty`. So a page path never has a dot, and a download is a
file in `routes/`. Do not render a page from `routes/`, because it has no asset tags there.

## Rules

- **A GET changes nothing; a form changes things.** A successful form answers `303` (`c.redirect(url, 303)`,
  or `refreshOrRedirect` for the phone apps) or, when `acceptsStream(c)`, with `<turbo-stream>` elements.
  A form with errors answers `422` with the form rendered again. Turbo refuses a `200` HTML answer to a POST.
- **The cheapest tool that works:** Drive with a morphing refresh, then a frame, then a stream, then a
  Stimulus controller. A page refresh, by redirecting to the same page or broadcasting `action="refresh"`,
  needs no ids and no stream templates.
- **One component per part, with a stable id.** Whatever a stream or a frame replaces has an `id`, and the
  page, the stream response and the broadcast all render it with the same component (`MessageItem`).
- **Broadcasts are Turbo Stream HTML published to a topic:** `broadcast(topic, <Stream …/>)` after the write,
  and `<turbo-live-stream-source topic>` on the page. Every topic is refused in `src/live.ts`'s `onSubscribe`
  until you allow it, because topic names are easy to guess.
- **daisyUI first.** Use a component's classes (`btn`, `card`, `list-row`, `join`), then Tailwind utilities.
  Take colors from the theme (`bg-base-100`, `text-base-content/60`, `text-error`), never with `dark:`. A
  theme toggle (`theme-controller`) has an `id` and `data-turbo-permanent` so it survives visits.
- **Data:** rows go in D1 (`void/db`, see the void skill). The example keeps its messages in KV only to
  stay short.
- **Commands are Void's and Vite+'s,** never wrangler's. `vp` is the project's own (`npx vp …`, or the
  `npm run` scripts).

## Where things go

| To add | Write | Check |
|---|---|---|
| A page | `app.get("/path", (c) => c.html(<Layout c={c} title="…"><View/></Layout>))`, with its view in `src/views/` | `curl localhost:5173/path`; follow a link to it, and `window` keeps a mark you set (Drive) |
| A form | `<form action method="post">` and `app.post`: on success `streamResponse(c, …)` when `acceptsStream(c)`, else `c.redirect(url, 303)`; on errors `422` | `curl -X POST -H 'Accept: text/vnd.turbo-stream.html' --data-urlencode field=…` returns `text/vnd.turbo-stream.html` |
| A part that loads or navigates by itself | `<turbo-frame id="x" src="/x" loading="lazy">`. `/x` answers with only the frame when `frameRequest(c) === "x"`, and with the whole page otherwise | `curl -H 'Turbo-Frame: x' /x` returns one `<turbo-frame id="x">` |
| Live updates for other viewers | `<turbo-live-stream-source topic="t">` in the page, `await broadcast("t", <Stream action="append" target="list">…</Stream>)` after the write, and `t` allowed in `onSubscribe` | Two browser windows with separate cookies; send from one, and it shows in the other once |
| Behavior in the browser | `src/controllers/name_controller.ts` and `data-controller="name"` (stimulus skill) | The browser console has no Stimulus error; the behavior survives a Drive visit and coming back |
| What only the phone apps do | Path configuration, a bridge component, `isNative(c)` (hotwire-native skill) | `curl -A 'Hotwire Native iOS;' …` |
| Styling | daisyUI classes in the JSX; `src/app.css` only for what classes cannot say | Light and dark theme both readable |
| JSON, a download or a webhook | A file in `routes/` with `defineHandler` (void skill) | `curl` |

## Commands

| Command | Does |
|---|---|
| `npm run dev` (`vp dev`) | Runs the app locally on Cloudflare's runtime, with local KV, D1 and Durable Objects |
| `npx vp check` | Format, then lint with types. `npx vp check --fix` formats |
| `npx tsc --noEmit` | Types |
| `npm run build` (`vp build`) | The Worker and the hashed browser bundle in `.cloudflare/output/` |
| `npm run preview` (`vp preview`) | Serves the production build locally |
| `npx void deploy --platform cloudflare` | The first deploy to your own account: builds, provisions the bindings the code uses (KV, D1, the live stream's Durable Object), applies migrations, deploys, and prints the `*.workers.dev` URL. Later deploys are `npx void deploy`. It writes `void.lock.json` (the resource ids): commit it |
| `npx cf workers delete <name> --force`, `npx cf kv namespaces delete <id> --force` | Take a deployment down. Void has no command for it; `cf`, Cloudflare's CLI, comes with Void. The ids are in `void.lock.json` |

Vite+ (`vp`) has no skill of its own. Its documentation for agents is https://viteplus.dev/llms-full.txt.

## A new app

Copy `example/` (`git clone --depth 1 https://github.com/joeblew999/hotwire-skills && cp -r
hotwire-skills/example my-app`), rename it in `package.json`, delete the `void.lock.json` line from its
`.gitignore` (the example keeps it out because others copy it), then `npm install`. To add Hotwire to an existing
Void app instead:

1. Add the packages: `npm install @hotwired/turbo @hotwired/stimulus hono` and
   `npm install -D tailwindcss @tailwindcss/vite daisyui @types/hotwired__turbo`
   (and `@hotwired/hotwire-native-bridge` for bridge components).
2. Set Hono's JSX and add `tailwindcss()` in `vite.config.ts`. In `tsconfig.json`, set `"jsx": "react-jsx"`
   and `"jsxImportSource": "hono/jsx"`.
3. Create `src/main.ssr.tsx`, `src/main.client.ts`, `src/app.tsx`, `src/views/layout.tsx` and
   `src/turbo.tsx` as the example has them. Void needs both entries or neither.
