# hotwire-skills

Build web apps, and their iOS and Android apps, with [Hotwire](https://hotwired.dev) on
[Void](https://void.cloud) and [Vite+](https://viteplus.dev) on Cloudflare Workers, styled with
[daisyUI](https://daisyui.com). The server renders HTML; [Turbo](https://turbo.hotwired.dev) and
[Stimulus](https://stimulus.hotwired.dev) make it feel like an app; [Hotwire Native](https://native.hotwired.dev)
puts the same pages in the phone apps.

This repository has three things:

- **[A guide](docs/README.md)** that explains each part, from the first page to deploying.
- **[An example app](example)** to start from, with tests and CI.
- **Claude Code plugins** that hold the same rules for Claude, so you and Claude work from one guide.

## Start an app

You need [mise](https://mise.jdx.dev). It loads the tools, and Vite+ (`vp`) does everything else.

```sh
npx degit joeblew999/hotwire-skills/example my-app
cd my-app
mise install       # the tools in mise.toml: Node, Vite+, mkcert, and the phone apps' tools
vp install         # the npm packages
vp dev             # https://localhost:5173
```

The app has pages through Turbo Drive, a form answered with Turbo Streams, a lazy Turbo Frame, live updates
to every open page, Stimulus controllers, daisyUI themes, and the Hotwire Native path configurations and a
bridge component. Read [Getting started](docs/01-getting-started.md) for a tour.

| Command | Does |
|---|---|
| `vp dev` | Runs the app locally on Cloudflare's runtime, over https |
| `vp check` | Formatting, lint and types |
| `vp test` | Tests what the server answers to Turbo and the phone apps |
| `vp run test:browser` | Tests Turbo, Stimulus and live updates in Chromium, with Maestro flows |
| `vp build` | Production build |
| `vp run deploy --platform cloudflare` | Deploys to your Cloudflare account |
| `vp run` | Lists the other tasks (`vite.config.ts`) |

## The phone apps

On a Mac with [mise](https://mise.jdx.dev) and Xcode, in the app's directory (`my-app`, or `example/` here):

```sh
mise install && vp install && vp run setup   # once: the tools, the packages, the CA, the simulators, the emulators
vp run workspace                             # the dev server, the web app and both apps, side by side; leave it open
vp run test:all                              # every test: the server, the browser, then both apps with Maestro
```

A change to a page shows in the browser and both apps by itself; only Swift or Kotlin needs a build. See
[Hotwire Native](docs/08-hotwire-native.md).

## The guide

1. [Getting started](docs/01-getting-started.md)
2. [Pages](docs/02-pages.md)
3. [Forms](docs/03-forms.md)
4. [Frames](docs/04-frames.md)
5. [Live updates](docs/05-live-updates.md)
6. [Stimulus](docs/06-stimulus.md)
7. [Styling](docs/07-styling.md)
8. [Hotwire Native](docs/08-hotwire-native.md)
9. [Testing](docs/09-testing.md)
10. [Deploying](docs/10-deploying.md)
11. [What the flows show](docs/11-flows.md)
12. [Signing in](docs/12-sign-in.md)

## With Claude Code

This repository is also a Claude Code plugin marketplace:

```
/plugin marketplace add joeblew999/hotwire-skills
/plugin install hotwire@hotwire-skills
```

`hotwire` brings `turbo`, `stimulus`, `void` and `daisyui` with it. Add `hotwire-native` for the phone apps.
The skills hold the rules and point to the guide above.

| Plugin | What it knows | From |
|---|---|---|
| `hotwire` | Where each page, form, frame, stream, broadcast, controller and test goes in a Void app | here |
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
docs/                             the guide
example/                          the app the guide and the skills describe
plugins/<name>/                   a plugin: .claude-plugin/plugin.json and skills/<name>/SKILL.md
.claude-plugin/marketplace.json   the marketplace
.github/workflows/check.yml       CI: the example's checks, tests and build; plugin validation
```

A change to how something works changes the example, its test, the guide page and the skill together. See
[AGENTS.md](AGENTS.md) for the rules and the checks.
