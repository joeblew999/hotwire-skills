# Pages

A page is a GET route in the router that renders HTML. The router is one [Hono](https://hono.dev) app,
[`src/app.tsx`](../example/src/app.tsx):

```tsx
app.get("/about", (c) =>
  c.html(
    <Layout c={c} title="About">
      <About />
    </Layout>,
  ),
);
```

`<About />` is a component in `src/views/`. It is [Hono JSX](https://hono.dev/docs/guides/jsx): it looks like
React, but it renders to an HTML string on the server and never runs in the browser. So write `class` (not
`className`), plain attributes such as `data-controller`, and custom elements such as `<turbo-frame>`. A list
needs no `key`.

Route parameters, queries and headers come from Hono's context: `c.req.param("id")`, `c.req.query("q")`,
`c.req.header("Turbo-Frame")`. A GET never changes anything, because Turbo prefetches links when the pointer
hovers over them.

## The layout

[`src/views/layout.tsx`](../example/src/views/layout.tsx) renders the document around every page. It does
three things that Turbo depends on:

- It puts the browser bundle's tags (`tags.css`, `tags.preloads`, `tags.body`, which Void passes in) in
  `<head>`, marked `data-turbo-track="reload"`. Turbo keeps `<head>` between pages, and reloads fully when a
  tracked tag changes, which is what happens when you deploy a new version.
- It sets `<meta name="turbo-refresh-method" content="morph">` and `<meta name="turbo-refresh-scroll"
  content="preserve">`, so that reloading the same page changes only what changed and keeps the scroll
  position (see [Live updates](05-live-updates.md)).
- It leaves out the web navbar and dock in the phone apps, which draw their own ([Hotwire Native](08-hotwire-native.md)).

## Navigation

The top-level pages are one list, in [`src/views/nav.tsx`](../example/src/views/nav.tsx), drawn three ways:

| Where | What shows them | Made of |
|---|---|---|
| A browser, wide | daisyUI's `navbar`, the pages in a `menu menu-horizontal` | `Navbar`, hidden below the `sm` breakpoint |
| A browser, phone-sized | daisyUI's `dock`, a bar fixed to the bottom, an icon and a label each | `Dock`, shown only below `sm`; the viewport has `viewport-fit=cover` so it clears the iPhone's home bar |
| The phone apps | Native tabs, each with its own stack | `SceneDelegate.swift` and `MainActivity.kt` ([Hotwire Native](08-hotwire-native.md#tabs)) |

They are plain links, so Turbo Drive follows them like any other. The server marks the page the request is for:
`menu-active` or `dock-active` shows it, and `aria-current="page"` says it. The bars are not
`data-turbo-permanent`: Turbo would keep the first page's bar, and its mark with it. A new top-level page is an entry
in `pages` and a tab in each app.

daisyUI has more for navigation, all plain HTML that Turbo needs nothing for: `breadcrumbs`, `tabs` (with a Turbo
Frame, the tab's content loads without the rest of the page), `pagination`, and `drawer` for a side menu.

## Which requests reach the router

Void answers some requests itself, before your router sees them:

| Request | Answered by |
|---|---|
| A path that has a file in `routes/` | That file. Use it for JSON, downloads, webhooks, and the live stream |
| A path that has a file in `public/` | The file, as it is |
| A path under `/api`, or whose last part has a dot (`/report.csv`) | Static files only, so make a download a file in `routes/` |
| Anything else, with any method | Your router, through `src/main.ssr.tsx` |

Do not render pages from `routes/`. A route there does not get the bundle's tags, so its page would have no
CSS and no Turbo.

## Turbo Drive

Every link and form on the page goes through Turbo Drive. Turbo fetches the next page, replaces `<body>` and
merges `<head>`, so the JavaScript and CSS stay loaded. You do not write anything for this. What it asks of
you:

- **Scripts** belong in the bundle (`src/main.client.ts`), never inline in `<body>`, because a script in
  the body runs again on every page.
- **Behavior** belongs in Stimulus controllers, which connect and disconnect as elements come and go. Code
  in a `DOMContentLoaded` handler runs only once ([Stimulus](06-stimulus.md)).
- **A link that must load normally** (a download, another site) gets `data-turbo="false"`.

See the Turbo handbook: https://turbo.hotwired.dev/handbook/drive

## Check

`curl localhost:5173/about` returns the page. In a browser, set `window.mark = 1` in the console, follow a
link, and `window.mark` is still `1` afterwards: Turbo swapped the page instead of reloading it.
`tests/turbo-drive.yaml` checks that the links reach their pages, and `vp test` that the navbar and dock mark the
page they are on.
