# Rules for agents

This repo is a guide for developers (`docs/`), the app it describes (`example/`), and a Claude Code plugin
marketplace (`.claude-plugin/marketplace.json`) with four plugins of its own in `plugins/` (`hotwire`, `turbo`,
`stimulus`, `hotwire-native`).

- **One stack.** Hotwire (Turbo, Stimulus, Hotwire Native) on Void and Vite+ on Cloudflare Workers, styled
  with daisyUI, with server HTML from Hono JSX. Before adding a second way to do something, don't: make the
  one way better.
- **Developers first.** Everything a person needs is in `docs/` and `example/`: how it works, how to start,
  how to test, how to deploy. Skills never hold knowledge that the guide lacks.
- **One source.** How a part works is its guide page. The `hotwire` skill holds the rules and links each
  page by its raw GitHub URL. The `turbo`, `stimulus` and `hotwire-native` skills are about their library on
  any backend, and link the official docs.
- **The example proves it.** A rule goes into the guide or a skill only after it has run in `example/`.
  What the server answers gets a test in `example/src/app.test.tsx`; what the browser does gets one in
  `example/tests/browser.test.ts`; what the phone apps do gets a Maestro flow in `example/native/flows/`. Change the example, its test, the guide page and the skill together.
- **Never copy another project's skill.** List it in `marketplace.json` from its owner: `github`, `npm`, or
  `git-subdir`. A `git-subdir` source takes a full `https://…git` URL, because the `owner/repo` shorthand
  clones over SSH. The entry's `name` is the plugin's own manifest name.
- **Short pages.** A guide page explains one part with the example's code, a way to check it, and what
  breaks. A skill is tables and rules, under 300 lines.
- **Bump `version`** in a plugin's `.claude-plugin/plugin.json` when its skill changes.

## Checks

CI (`.github/workflows/check.yml`) runs these on every pull request.

| What | Run |
|---|---|
| The example | In `example/`: `npx vp check`, `npx tsc --noEmit`, `npm test`, `npm run test:browser`, `npm run build` |
| The phone apps (a Mac) | In `example/`: `mise run test:ios`, `mise run test:android` |
| Marketplace and plugins | `claude plugin validate .` and `claude plugin validate plugins/<name>` |
| Installing from the marketplace | With `CLAUDE_CONFIG_DIR` set to a scratch directory: `claude plugin marketplace add ./`, then `claude plugin install <name>@hotwire-skills` |
| Links in the guide | Every `https://` link answers 200 |
