// `vp run check` runs this: the example stands alone, and in step with the repository around it. A copy of example/
// runs its own CI workflow, so that workflow has the steps this repository's runs for it; and the tools both
// mise.toml files name are the same versions.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fail, root } from "./lib.ts";

const read = (path: string) => readFileSync(join(root, path), "utf8");

/** A workflow job's commands: its `run:` lines, in order. */
function commands(workflow: string, job: string): Array<string> {
  const lines = workflow.split("\n");
  const start = lines.findIndex((line) => line === `  ${job}:`);
  const next = lines.findIndex((line, i) => i > start && /^ {2}\S/.test(line));
  return lines
    .slice(start + 1, next === -1 ? undefined : next)
    .map((line) => /^\s+- run: (.+)$/.exec(line)?.[1])
    .filter((command) => command !== undefined);
}

const problems: Array<string> = [];

const ours = commands(read(".github/workflows/check.yml"), "app");
const theirs = commands(read("example/.github/workflows/check.yml"), "app");
if (ours.length === 0 || ours.join("\n") !== theirs.join("\n")) {
  problems.push(
    `The app job's steps differ:\n  .github/workflows/check.yml: ${ours.join("; ")}\n  example/.github/workflows/check.yml: ${theirs.join("; ")}`,
  );
}

/** The version a mise.toml gives a tool. */
const version = (file: string, tool: string) =>
  new RegExp(`^${tool} = "([^"]+)"`, "m").exec(read(file))?.[1];
for (const tool of ["node", "vp"]) {
  if (version("mise.toml", tool) !== version("example/mise.toml", tool)) {
    problems.push(`mise.toml and example/mise.toml name different versions of ${tool}.`);
  }
}

if (problems.length > 0) {
  fail(problems.join("\n"));
}
console.log("The example's workflow and tools are in step with the repository's.");
