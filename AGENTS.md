# Rules for agents

This repo is three things that are one: a guide for developers (`docs/`), the app it describes (`example/`), and a
Claude Code plugin marketplace (`.claude-plugin/marketplace.json`).

| Folder | Is | Its commands |
|---|---|---|
| `docs/` | The guide, and the `hotwire` plugin: its skill (`docs/skills/hotwire/SKILL.md`) holds the rules and reads the pages beside it from the installed plugin | the root's `vp run check`, `vp run docs:*` |
| `example/` | A whole app, which developers copy (`npx degit …/example`): its code, tests, CI, and its own rules, [`example/AGENTS.md`](example/AGENTS.md) | `vp` and `vp run <task>` in `example/` |
| `plugins/` | The `turbo`, `stimulus` and `hotwire-native` plugins: each about its library on any backend, linking the official docs | the root's `vp run check` |
| the root | The marketplace, and the repository's own tasks (`vite.config.ts`, `tasks/`, `mise.toml`): nothing is installed here | `vp run check`, `vp run docs:publish`, `vp run deploy` |

Work in `example/` follows `example/AGENTS.md` (one stack, mise and Vite+, the developer's commands, Maestro, Vite
modes, the app's lifecycle). These are the repository's:

- **Developers first.** Everything a person needs is in `docs/` and `example/`: how it works, how to start, how to
  test, how to deploy. Skills never hold knowledge that the guide lacks.
- **One source.** How a part works is its guide page, and nowhere else. The `hotwire` skill is the rules, and names
  each page, which it reads as a file of its plugin (`${CLAUDE_PLUGIN_ROOT}/<page>`): never a copy of a page, never a
  fetch. The app's commands and lifecycle are `example/AGENTS.md`; the guide and the skill point there.
- **The example proves it.** A rule goes into the guide or a skill only after it has run in `example/`. Change the
  example, its test or flow, the guide page and the skill together.
- **The example stands alone.** A copy of `example/` is a complete project: what it needs is inside it (its CI
  workflow, `AGENTS.md`, `.mcp.json`, `mise.toml`), and nothing in it reaches for this repository. What only this
  repository needs (the guide's media, validating the plugins) is a task at the root.
- **Never copy another project's skill.** List it in `marketplace.json` from its owner: `github`, `npm`, or
  `git-subdir`. A `git-subdir` source takes a full `https://…git` URL, because the `owner/repo` shorthand clones over
  SSH. The entry's `name` is the plugin's own manifest name.
- **No `version` in our plugins.** Without one, Claude Code takes the commit of the plugin's folder, so every change
  to a page or a skill is a new version by itself.
- **Short pages.** A guide page explains one part with the example's code, a way to check it, and what breaks. Pages
  have no numbers: `docs/README.md` gives their order. A skill is tables and rules, under 300 lines.
- **One push, when it is done.** Finish the change, run its checks here, then push once. Never push to see what CI
  says, and never stack a fix on a run that is still going: read the newest run, cancel the older ones.

## The lifecycle

A change is done when every stage it touches is: not only the code. The app's own stages are in `example/AGENTS.md`.

| Stage | Commands | Keep in step |
|---|---|---|
| The app | in `example/`: its lifecycle, ending with `vp run test:all` on a Mac | `docs/getting-started.md` for a new command or file |
| Document | the page in `docs/`; a new page is named in `docs/README.md`, `README.md` and the skill's table | The skill's rules, when the page's rule changed. An environment variable the example reads: its row in `docs/getting-started.md` |
| The guide's media | at the root: `vp run docs:publish` (a Mac; it runs the example's `test:all`, which replays each flow whose last pass still stands, then uploads the flows' screenshots) | `docs/flows.md` links each screenshot on the `docs-media` release, never in git |
| Check | at the root: `vp run check` | The marketplace entry, when a plugin's folder or name changed |
| Deploy | at the root: `vp run deploy`, only when asked: the example's own deploy, to this repository's address (`tasks/deploy.ts`), then `HOTWIRE_URL=https://… vp run flows:web guide` in `example/` | The example never names that address: it reads `HOTWIRE_HOST` and `HOTWIRE_EMAIL_FROM` from the shell |
| CI | `.github/workflows/check.yml`, on every pull request and on main: the app's `vp run ci`, then the root's `vp run check`. Linux, a few minutes: every flow runs there, as nothing is kept between its runs | Its `app` job has the same steps as `example/.github/workflows/check.yml`, which a copy runs (`vp run check` compares them) |
| Pull request | one push; what `vp run test:all` passed, in its description | The flows in the phone apps are a Mac's, never CI's |

## Checks

| What | Run |
|---|---|
| The example | In `example/`: `vp run ci` (what CI runs), or `vp run test:all` (with the phone apps, on a Mac) |
| The guide and the plugins | At the root: `vp run check` (Claude Code validates the marketplace and each plugin; every link between pages leads to a file; the skill names every page; every variable the example reads is in the guide's table; every screenshot is on the release; the example stands alone) |
| Links to other sites | At the root: `vp run docs:links` (every `https://` link answers; by hand, as other sites decide it) |
| Installing from the marketplace | With `CLAUDE_CONFIG_DIR` set to a scratch directory: `claude plugin marketplace add ./`, then `claude plugin install <name>@hotwire-skills` |
