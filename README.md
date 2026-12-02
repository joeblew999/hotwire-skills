# hotwire-skills

Claude Code plugins for building with [Hotwire](https://hotwired.dev): [Turbo](https://turbo.hotwired.dev),
[Stimulus](https://stimulus.hotwired.dev) and [Hotwire Native](https://native.hotwired.dev), on
[Void](https://void.cloud) and [Vite+](https://viteplus.dev) on Cloudflare Workers, styled with
[daisyUI](https://daisyui.com).

This repository is a plugin marketplace. It has four plugins of its own, and it lists the plugins of what the
stack is built with from their owners' repositories, so they stay current.

## Install

In Claude Code:

```
/plugin marketplace add joeblew999/hotwire-skills
/plugin install hotwire@hotwire-skills
```

`hotwire` brings `turbo`, `stimulus`, `void` and `daisyui` with it. Add `hotwire-native` for the phone apps.
From a shell, use `claude plugin marketplace add joeblew999/hotwire-skills` and
`claude plugin install hotwire@hotwire-skills`.

## The plugins

| Plugin | What it knows | From |
|---|---|---|
| `hotwire` | A Hotwire app on Void: where each page, form, frame, stream, broadcast and controller goes, and the commands | here |
| `turbo` | What the server owes Turbo Drive, forms, Frames, Streams and page refreshes, and why each breaks. Any backend | here |
| `stimulus` | Controllers that survive Turbo, registered with Vite, written in TypeScript | here |
| `hotwire-native` | iOS and Android apps: path configuration, native-aware redirects, bridge components | here |
| `void` | Void's CLI, routes, D1, KV, live streams, auth and deploy, with the docs for its version | [`void` on npm](https://www.npmjs.com/package/void) (voidzero-dev) |
| `daisyui` | daisyUI's components, colors and themes | [saadeghi/daisyui](https://github.com/saadeghi/daisyui) |
| `cloudflare` | The Workers platform under Void, plus Cloudflare's MCP server | [cloudflare/skills](https://github.com/cloudflare/skills) |
| `hotwire-club-skills` | Community: Hotwire Club's patterns | [TheHotwireClub/hotwire_club-skills](https://github.com/TheHotwireClub/hotwire_club-skills) |
| `better-stimulus` | Community: betterstimulus.com's practices | [maquina-app/rails-claude-code](https://github.com/maquina-app/rails-claude-code/tree/main/better-stimulus) |

Vite+ publishes no Claude plugin, so the `hotwire` skill points to its docs for agents,
https://viteplus.dev/llms-full.txt. If you already installed daisyUI's plugin
from its own marketplace, skip `daisyui@hotwire-skills` so its skill does not load twice.

## The example

[`example/`](example) is the smallest complete app, and every rule in the skills has been run there. It has
pages through Turbo Drive, a form answered with Turbo Streams, a lazy Turbo Frame, a live broadcast to every
open page through `void/live`, Stimulus controllers, daisyUI themes, and the Hotwire Native path
configurations and a bridge component. It has been deployed to Cloudflare and checked there, broadcasts
included, then taken down.

```sh
cd example
npm install
npm run dev        # http://localhost:5173
npx vp check       # format, lint
npm run build
npx void deploy --platform cloudflare   # to your Cloudflare account
```

## Layout

```
.claude-plugin/marketplace.json   the marketplace: this repo's plugins and the owners' ones
plugins/<name>/                   a plugin: .claude-plugin/plugin.json and skills/<name>/SKILL.md
example/                          the app the skills describe
```
