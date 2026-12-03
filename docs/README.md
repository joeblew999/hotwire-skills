# Hotwire on Void: the guide

How to build a web app (and its iOS and Android apps) with Hotwire on Void, Vite+ and Cloudflare Workers,
styled with daisyUI. Each page explains one part, using the working app in [`example/`](../example), and
links to the official docs for the library behind it.

1. [Getting started](getting-started.md): create an app, run it, and see how a request goes through it
2. [Pages](pages.md): a file in `routes/` for each address, the layout, components in Hono JSX, and which file answers a request
3. [Forms](forms.md): redirects, errors, and answering with Turbo Streams
4. [Frames](frames.md): parts of a page that load and navigate by themselves
5. [Live updates](live-updates.md): broadcasting changes to every open page
6. [Stimulus](stimulus.md): behavior in the browser
7. [Styling](styling.md): daisyUI, Tailwind CSS 4 and themes
8. [Signing in](sign-in.md): email codes and passkeys, with Better Auth and Void's email
9. [Hotwire Native](hotwire-native.md): the iOS and Android apps
10. [Testing](testing.md): what `vp test` checks, the flows in a real browser, and CI
11. [Deploying](deploying.md): Cloudflare, and taking a deployment down
12. [What the flows show](flows.md): the flows' screenshots and videos, of the web app and both phone apps

## The stack

| Part | Does | Docs |
|---|---|---|
| [Void](https://void.cloud) | Runs the app on Cloudflare Workers: routing, KV, D1, live streams, auth, email, deploys | https://void.cloud/guide/ |
| [Vite+](https://viteplus.dev) (`vp`) | Dev server, build, format, lint, tests | https://viteplus.dev/guide/ |
| [Hono](https://hono.dev) | The router and the JSX that renders HTML on the server | https://hono.dev/docs/ |
| [Turbo](https://turbo.hotwired.dev) | Navigation, forms, frames and streams without page reloads | https://turbo.hotwired.dev/handbook/introduction |
| [Stimulus](https://stimulus.hotwired.dev) | Small controllers for behavior in the browser | https://stimulus.hotwired.dev/handbook/introduction |
| [Hotwire Native](https://native.hotwired.dev) | iOS and Android apps around the same pages | https://native.hotwired.dev/overview/how-it-works |
| [daisyUI](https://daisyui.com) | Component classes and themes for Tailwind CSS 4 | https://daisyui.com/components/ |

The idea is that the server renders HTML, and the browser gets nothing else. There is no client framework,
no JSON API behind the pages, and no state to sync. Turbo makes the HTML feel like an app, and Stimulus adds
the little behavior HTML cannot do.

## Using Claude Code

This folder is also the `hotwire` Claude Code plugin (see the [README](../README.md) to install it). Its skill,
[`skills/hotwire/SKILL.md`](skills/hotwire/SKILL.md), holds the rules, and reads these pages from the installed plugin
when it works on a part. So you and Claude work from the same guide: a page changed here is the page Claude reads.
