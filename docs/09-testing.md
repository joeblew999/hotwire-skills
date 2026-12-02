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

## What to check in a browser

The tests cover the server's half. What Turbo does with it in the browser is worth a look whenever you change
it. Run `npm run dev` and:

| Check | How |
|---|---|
| Navigation does not reload | Set `window.mark = 1` in the console, follow a link, and `window.mark` is still `1` |
| The form updates in place | Send a message: it appears, the input empties, and the URL stays |
| Broadcasts reach other pages | Open a second window with separate cookies (private mode) and send from the first: it appears once in both |
| The frame loads | The stats panel fills in below the messages |
| The theme survives navigation | Switch to Dark, then follow a link |
| No errors | The browser console is empty |

## In CI

[`.github/workflows/check.yml`](../.github/workflows/check.yml) runs `npx vp check`, `npx tsc --noEmit`,
`npx vp test` and `npx vp build` on every pull request, and validates the Claude Code plugins.
