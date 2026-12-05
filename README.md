# hotwire-skills

Build web apps, and their iOS and Android apps, with [Hotwire](https://hotwired.dev) on
[Void](https://void.cloud) and [Vite+](https://viteplus.dev) on Cloudflare Workers, styled with
[daisyUI](https://daisyui.com). The server renders HTML; [Turbo](https://turbo.hotwired.dev) and
[Stimulus](https://stimulus.hotwired.dev) make it feel like an app; [Hotwire Native](https://native.hotwired.dev)
puts the same pages in the phone apps.

This repository is three things that are one:

- **[A guide](docs/README.md)** that explains each part, from the first page to deploying.
- **[An example app](example)**, the one the guide describes: a whole project to start from, with its tests, its CI
  and its rules for AI agents.
- **Claude Code plugins.** The guide is itself the `hotwire` plugin: its skill holds the rules and reads the same
  pages you do, so you and Claude work from one guide.

## Start an app

You need [mise](https://mise.jdx.dev). It loads the tools, and Vite+ (`vp`) does everything else.

```sh
npx degit joeblew999/hotwire-skills/example my-app
cd my-app
mise install       # the tools in mise.toml: Node, Vite+, mkcert, and the phone apps' tools
vp install         # the npm packages
vp dev             # https://hotwire.localhost:5173
```

The app has pages through Turbo Drive, a form answered with Turbo Streams, a lazy Turbo Frame, live updates
to every open page, Stimulus controllers, daisyUI themes, sign-in with email codes and passkeys, and the Hotwire
Native path configurations and bridge components. Read [Getting started](docs/getting-started.md) for a tour.

| Command | Does |
|---|---|
| `vp dev` | Runs the app locally on Cloudflare's runtime, over https |
| `vp check` | Formatting, lint and types |
| `vp test` | Tests what the server answers to Turbo and the phone apps |
| `vp run test:web` | Tests Turbo, Stimulus and live updates in Chromium, with the Maestro flows that also run in both phone apps: only those a change touched ([Testing](docs/testing.md#only-the-flows-a-change-touched)) |
| `vp build` | Production build |
| `vp run ci` | All four of those: what the app's CI runs on every pull request |
| `vp run deploy --platform cloudflare` | Deploys to your Cloudflare account |
| `vp run` | Lists the other tasks (`vite.config.ts`) |

## The phone apps

On a Mac with [mise](https://mise.jdx.dev) and Xcode, in the app's directory (`my-app`, or `example/` here):

```sh
mise install && vp install && vp run setup   # once: the tools, the packages, the commit hook, the CA, the first data
vp run workspace                             # the dev server, the web app and both apps, side by side; leave it open
vp run test:all                              # what CI runs, then the same flows in both apps: those a change touched
```

A change to a page shows in the browser and both apps by itself; only Swift or Kotlin needs a build. The phone apps'
flows run on a Mac, before a pull request, and never in CI. See [Hotwire Native](docs/hotwire-native.md).

## The guide

1. [Getting started](docs/getting-started.md)
2. [Pages](docs/pages.md)
3. [Forms](docs/forms.md)
4. [Frames](docs/frames.md)
5. [Live updates](docs/live-updates.md)
6. [Stimulus](docs/stimulus.md)
7. [Styling](docs/styling.md)
8. [Signing in](docs/sign-in.md)
9. [Hotwire Native](docs/hotwire-native.md)
10. [Testing](docs/testing.md)
11. [Deploying](docs/deploying.md)
12. [What the flows show](docs/flows.md)

## With Claude Code

This repository is also a Claude Code plugin marketplace:

```
/plugin marketplace add joeblew999/hotwire-skills
/plugin install hotwire@hotwire-skills
```

In a copy of [`example/`](example), `vp run setup` does both: it installs the plugins its `.claude/settings.json`
names, which a project's settings never do by themselves. `hotwire` brings `turbo`, `stimulus`, `void` and `daisyui`
with it. Add `hotwire-native` for the phone apps. Our plugins carry no version number: each follows the commits of its
folder, and the settings here and in the example turn on the marketplace's `autoUpdate`, so each session brings the
guide as it is now (`/plugin marketplace update hotwire-skills` does it at once).

| Plugin | What it knows | From |
|---|---|---|
| `hotwire` | The guide above, and where each page, form, frame, stream, broadcast, controller and test goes in a Void app | here ([`docs/`](docs)) |
| `turbo` | What the server owes Turbo Drive, forms, Frames, Streams and page refreshes, and why each breaks. Any backend | here |
| `stimulus` | Controllers that survive Turbo, registered with Vite, written in TypeScript | here |
| `hotwire-native` | iOS and Android apps: path configuration, native-aware redirects, bridge components | here |
| `void` | Void's CLI, routes, D1, KV, live streams, auth and deploy, with the docs for its version | [`void` on npm](https://www.npmjs.com/package/void) |
| `daisyui` | daisyUI's components, colors and themes | [saadeghi/daisyui](https://github.com/saadeghi/daisyui) |
| `cloudflare` | The Workers platform under Void, and Cloudflare's MCP server | [cloudflare/skills](https://github.com/cloudflare/skills) |
| `hotwire-club-skills` | Community: Hotwire Club's patterns | [TheHotwireClub/hotwire_club-skills](https://github.com/TheHotwireClub/hotwire_club-skills) |
| `better-stimulus` | Community: betterstimulus.com's practices | [maquina-app/rails-claude-code](https://github.com/maquina-app/rails-claude-code/tree/main/better-stimulus) |

The plugins of what the stack is built with come from their owners, so they stay current. If you already have
daisyUI's or Cloudflare's plugin from their own marketplaces, skip ours so their skills don't load twice.

## Contributing

```
docs/                             the guide, which is the hotwire plugin: its pages, and skills/hotwire/SKILL.md
example/                          the app the guide describes: a whole project, with its own CI and AGENTS.md
plugins/<name>/                   the turbo, stimulus and hotwire-native plugins
.claude-plugin/marketplace.json   the marketplace
vite.config.ts, tasks/, mise.toml the repository's own tasks: vp run check, vp run docs:publish
.github/workflows/check.yml       CI: the app's `vp run ci`, then the root's `vp run check`
```

A change to how something works changes the example, its test, the guide page and the skill together. Before a pull
request, on a Mac: `vp run test:all` in `example/`, and `vp run check` at the root. See [AGENTS.md](AGENTS.md) for the
rules.
