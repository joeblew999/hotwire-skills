# Testing

```sh
npm test
```

runs [`src/app.test.tsx`](../example/src/app.test.tsx) with Vitest (through `vp test`). The tests ask the app's
own router what the server owes Turbo and the phone apps:

- Pages render the document, with the bundle's tags tracked in `<head>`, and leave out the navbar in the apps.
- The inline form answers with `text/vnd.turbo-stream.html`, appends the message, replaces the form, and
  broadcasts the append. An empty message gets `422`.
- The standalone form redirects with `303`, to `/` in a browser and to `/refresh_historical_location` in the
  apps. An empty message renders the page with `422`.
- A frame request gets the frame alone, and a plain visit gets the whole page.
- Unknown paths get `404`.

## How the tests work

They call the router directly, `app.request(path, init, env)`, with no server running. The `env` carries
the bundle's tags, as `src/main.ssr.tsx` would pass them. Tests run in Node, not in a Worker, so the Cloudflare
bindings are replaced with fakes ([Void's testing guide](https://void.cloud/guide/testing)):

```ts
vi.mock("void/kv", () => ({ kv: { map: (prefix) => ({ get, put, list }) } }));   // an in-memory Map
vi.mock("void/live", () => ({ defineLiveStream: () => ({ publish }) }));        // records what was broadcast
```

Add a test next to each route you add: what it answers, with which status and content type, for a browser and
for the apps.

## Tests in a real browser

```sh
npx playwright install chromium   # once
npm run test:browser
```

runs [`tests/browser.test.ts`](../example/tests/browser.test.ts). [`tests/dev-server.ts`](../example/tests/dev-server.ts)
starts `vp dev` on a free port, and the tests drive Chromium against it with the
[`playwright`](https://playwright.dev/docs/library) library, through the same `vp test`:

| Test | Checks |
|---|---|
| Turbo Drive | Following a link keeps a mark set on `window`, so the page was swapped, not reloaded; the theme toggle survives it |
| The inline form | The message appears in place, the input empties, the URL stays; an empty message shows its error |
| Live updates | A message sent from one browser context (its own cookies) reaches another once, and still does after that page followed links away and back |
| The stats frame | It loads from `/stats` when scrolled into view |
| The standalone form | It redirects to the messages, which show the new one |

Every test fails on a console error. Two things make them reliable without waiting on timers:
`<turbo-live-stream-source>` gets a `connected` attribute once broadcasts reach it, and a visit waits for
`turbo:load`, past the cached preview Turbo shows first.

## In CI

[`.github/workflows/check.yml`](../.github/workflows/check.yml) runs `npx vp check`, `npx tsc --noEmit`, both
test suites and `npx vp build` on every pull request, and validates the Claude Code plugins.
