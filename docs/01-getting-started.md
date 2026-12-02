# Getting started

You need Node.js 24.22+ or 26.12+ (the example pins `26.12.1` in `.node-version`).

## Create an app

Copy the example into a new directory and install it:

```sh
npx degit joeblew999/hotwire-skills/example my-app
cd my-app
npm install
npm run dev
```

Open http://localhost:5173 (https://localhost:5173 once `mise run setup` has made the dev certificate). The dev server runs your app on Cloudflare's own runtime, with local KV, D1 and
Durable Objects, so what works here works when deployed. Change a file and the page reloads.

Rename the app in `package.json` (`"name"`). That name becomes the Worker's name on Cloudflare.

## The commands

| Command | Does |
|---|---|
| `npm run dev` | Runs the app locally |
| `npm test` | Tests the server's answers, in a second ([Testing](09-testing.md)) |
| `npm run test:browser` | Tests Turbo, Stimulus and live updates in Chromium (`npx playwright install chromium` once) |
| `npx vp check` | Checks formatting and lint (`npx vp check --fix` formats) |
| `npx tsc --noEmit` | Checks types |
| `npm run build` | Builds for production |
| `npm run preview` | Serves the production build locally |
| `npx void deploy --platform cloudflare` | Deploys to your Cloudflare account ([Deploying](10-deploying.md)) |

`vp` is Vite+'s command and is installed in the project, so run it through `npx vp` or the `npm run`
scripts.

The phone apps have commands of their own, run with [mise](https://mise.jdx.dev) from the app's `mise.toml`:
`mise run dev:workspace` runs the dev server, the web app and both apps side by side, and a change to a page shows in
all three by itself; `mise run test` runs every test ([Hotwire Native](08-hotwire-native.md)).

## What is where

```
src/
  main.ssr.tsx         every request Void does not answer itself comes here
  app.tsx              the router: every page, form and frame
  views/               HTML, as Hono JSX components
  turbo.tsx            what Turbo needs from the server, written once
  main.client.ts       the browser's bundle: Turbo, Stimulus, the CSS
  app.css              Tailwind CSS and daisyUI
  controllers/         Stimulus controllers, one file each
  live.ts              the live stream that broadcasts go through
  live-stream-source.ts  the element that hands broadcasts to Turbo
  messages.ts          the example's data (Workers KV)
  app.test.tsx         the server tests
tests/                 the browser tests, and the dev server they run against
native/                the iOS and Android apps, their Maestro flows, and the scripts that run them
mise.toml              the tools (Node, Java, XcodeGen, Maestro, Android's) and the commands for the apps
routes/live.ts         the live stream's endpoint
public/                static files, served as they are (path configurations, favicon)
vite.config.ts         Vite+ and Void configuration
void.config.ts         Worker settings
```

## How a request goes through the app

1. Void looks for a file in `routes/` for the path (`routes/live.ts` answers `/live`), then for a file in
   `public/` (`public/favicon.svg` answers `/favicon.svg`).
2. Everything else, whatever its method (GET, POST or any other), goes to `src/main.ssr.tsx`. That file hands
   the request to the router in `src/app.tsx`, along with the HTML tags for the browser's bundle:

   ```tsx
   export default defineRender((c, tags) => app.fetch(c.req.raw, { ...c.env, tags }, c.executionCtx));
   ```

3. The router renders a page, answers a form, or answers a frame, always with HTML.
4. In the browser, Turbo takes over links and forms. It fetches the next page and swaps the body instead of
   reloading, applies stream answers, and loads frames.

Read [Pages](02-pages.md) next.

## Adding Hotwire to an existing Void app

1. `npm install @hotwired/turbo @hotwired/stimulus hono` and
   `npm install -D tailwindcss @tailwindcss/vite daisyui @types/hotwired__turbo`.
2. In `vite.config.ts`, add `oxc: { jsx: { runtime: "automatic", importSource: "hono/jsx" } }` and the
   `tailwindcss()` plugin. In `tsconfig.json`, set `"jsx": "react-jsx"` and `"jsxImportSource": "hono/jsx"`.
3. Copy `src/main.ssr.tsx`, `src/main.client.ts`, `src/app.tsx`, `src/views/layout.tsx` and `src/turbo.tsx`
   from the example. Void needs both `main.ssr` and `main.client`, or neither.
