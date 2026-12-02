import { spawn } from "node:child_process";
import { createServer } from "node:net";

// Runs the app's dev server (vp dev, on Cloudflare's runtime) for the browser tests, and stops it after.
// The tests find it at process.env.APP_URL.
export default async function setup() {
  const port = await freePort();
  const url = `http://localhost:${port}`;
  const server = spawn("npx", ["vp", "dev", "--port", String(port), "--strictPort"], {
    stdio: "ignore",
    detached: true,
  });
  process.env.APP_URL = url;

  const deadline = Date.now() + 60_000;
  for (;;) {
    if (server.exitCode !== null) {
      throw new Error(`vp dev exited with code ${server.exitCode}`);
    }
    if (Date.now() > deadline) {
      throw new Error(`vp dev did not answer on ${url} within 60s`);
    }
    if (await answers(url)) {
      break;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 500);
    });
  }

  return () => {
    // vp dev starts workerd under it: stop the whole process group.
    if (server.pid !== undefined) {
      process.kill(-server.pid, "SIGTERM");
    }
  };
}

async function answers(url: string): Promise<boolean> {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, () => {
      const address = probe.address();
      probe.close(() => {
        if (address !== null && typeof address === "object") {
          resolve(address.port);
        } else {
          reject(new Error("no free port"));
        }
      });
    });
  });
}
