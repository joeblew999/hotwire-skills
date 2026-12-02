// `vp run check` runs this: Claude Code validates the marketplace (.claude-plugin/marketplace.json) and each plugin
// whose folder is in this repository (`claude plugin validate`). The other plugins are their owners'.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fail, root, run } from "./lib.ts";

type Marketplace = { plugins: Array<{ name: string; source: unknown }> };

const marketplace: Marketplace = JSON.parse(
  readFileSync(join(root, ".claude-plugin/marketplace.json"), "utf8"),
);
await run("claude", ["plugin", "validate", "."]);
for (const { name, source } of marketplace.plugins) {
  if (typeof source !== "string") {
    continue;
  }
  if (!existsSync(join(root, source, ".claude-plugin/plugin.json"))) {
    fail(`The marketplace lists ${name} at ${source}, which has no .claude-plugin/plugin.json.`);
  }
  await run("claude", ["plugin", "validate", source]);
}
