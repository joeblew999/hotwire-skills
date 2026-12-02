// What the repository's tasks share. They are TypeScript that Node runs as it is, through `vp run` (vite.config.ts).
import { execFile, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("..", import.meta.url));

export function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Runs a command, its output on this terminal; rejects if it fails. */
export function run(command: string, args: Array<string>, cwd = root): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`${command} ${args.join(" ")} failed (${code})`));
      }
    });
  });
}

/** A command's output, trimmed; rejects with what the command said when it fails. */
export function output(command: string, args: Array<string>): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(command, args, { cwd: root }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(`${command} ${args.join(" ")}: ${stderr.trim() || error.message}`));
      } else {
        resolve(stdout.trim());
      }
    });
  });
}
