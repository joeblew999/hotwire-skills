# Hotwire on Void

A web app, and its iOS and Android apps, with [Hotwire](https://hotwired.dev) on [Void](https://void.cloud) and
[Vite+](https://viteplus.dev) on Cloudflare Workers, styled with [daisyUI](https://daisyui.com). The server renders
HTML, Turbo and Stimulus make it feel like an app, and Hotwire Native puts the same pages in the phone apps
(`native/`).

Start your own from a copy. You need [mise](https://mise.jdx.dev), which loads the tools:

```sh
npx degit joeblew999/hotwire-skills/example my-app
cd my-app
mise install       # the tools in mise.toml
vp install         # the npm packages
vp dev             # https://hotwire.localhost:5173
```

| Command                               | Does                                                                                                                         |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `vp dev`                              | Runs the app locally on Cloudflare's runtime, over https                                                                     |
| `vp run workspace`                    | On a Mac, after `vp run setup`: the dev server, the web app and both phone apps side by side                                 |
| `vp run ci`                           | What CI runs (`.github/workflows/check.yml`): `vp check`, `vp test`, `vp build`, `vp run test:browser`                       |
| `vp run test:all`                     | On a Mac, before a pull request: what CI runs, then the same flows in both phone apps, each only when a file it uses changed |
| `vp run deploy --platform cloudflare` | Deploys to your Cloudflare account                                                                                           |
| `vp run`                              | Lists the other tasks (`vite.config.ts`)                                                                                     |

How each part works is [the guide](https://github.com/joeblew999/hotwire-skills/tree/main/docs), from
[Getting started](https://github.com/joeblew999/hotwire-skills/blob/main/docs/getting-started.md) to deploying.
[`AGENTS.md`](AGENTS.md) holds the rules an AI agent works by in the app.
