# Rules for agents

This repo is a Claude Code plugin marketplace (`.claude-plugin/marketplace.json`). It has four plugins of its
own in `plugins/` (`hotwire`, `turbo`, `stimulus`, `hotwire-native`) and one example app in `example/`.

- **One stack.** Hotwire (Turbo, Stimulus, Hotwire Native) on Void and Vite+ on Cloudflare Workers, styled
  with daisyUI, with server HTML from Hono JSX. Before adding a second way to do something, don't: make the
  one way better.
- **Never copy another project's skill.** List it in `marketplace.json` from its owner's repository or
  package: `github`, `npm`, or `git-subdir`. A `git-subdir` source takes a full `https://…git` URL,
  because the `owner/repo` shorthand clones over SSH and fails on machines without a key. The entry's `name`
  is the plugin's own manifest name.
- **The example proves the skills.** A rule goes into a skill only after it has run in `example/`. Change
  the example and the skill together, and name the example's file in the skill.
- **Point to the docs, don't restate them.** A skill holds the rules, the server contract, and what breaks.
  How each part works is the official docs (the handbook pages and their Markdown sources), which the skill
  links.
- **Skills are short.** A table of where things go, rules, and a symptom-to-cause table. Under 300 lines.
- **Bump `version`** in a plugin's `.claude-plugin/plugin.json` when its skill changes.

## Checks

| What | Run |
|---|---|
| Marketplace and plugins | `claude plugin validate .` and `claude plugin validate plugins/<name>` |
| Installing from the marketplace | With `CLAUDE_CONFIG_DIR` set to a scratch directory: `claude plugin marketplace add ./`, then `claude plugin install <name>@hotwire-skills` for each entry |
| The example | In `example/`: `npx vp check`, `npx tsc --noEmit`, `npm run build`; `npm run dev` and a browser for anything Turbo does |
