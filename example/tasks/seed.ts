// `vp run seed`: this mode's local data emptied, migrated and seeded from db/seed.ts, by Void's own `void db seed`
// (lib.ts, seedData). The developer's data, or with `--mode agent` the agent's: it is how to start over. The test
// runs seed their own, each time their server starts. With --fresh, which `vp run setup` gives, only where there is
// no data yet: a new checkout's first page has messages, and setting up again empties nothing.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { answers, devUrl, fail, mode, root, seedData, startDev, taskArgs } from "./lib.ts";

if (mode === "test") {
  fail(
    "The test runs seed their own data, each time their server starts: there is none to seed by hand.",
  );
}
const data = join(root, mode === "development" ? ".void" : `.void/${mode}`, "v3/d1");
if (taskArgs.includes("--fresh") && existsSync(data)) {
  console.log(`The ${mode} mode has data already, left as it is: \`vp run seed\` starts it over.`);
  process.exit(0);
}
if (await answers(devUrl)) {
  fail(
    `Stop the dev server at ${devUrl} first, and start it again after (${startDev}): Void's seed replaces the database's file, which a running server holds open.`,
  );
}
await seedData(mode);
console.log(`The ${mode} mode's data is now what db/seed.ts makes. Its dev server: ${startDev}.`);
