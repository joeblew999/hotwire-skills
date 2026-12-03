// The fingerprint or face reader of the device a flow runs on, which the flow touches for a passkey (flows/touch.js
// posts to READER/touch). Maestro has no step for one, so the command that starts Maestro has it (lib.ts,
// withReader).
//
// In the iOS app the passkey is iOS's: the simulator is told it knows a face, and at a touch, that it sees it.
//
// In a browser a passkey needs an authenticator to answer the page: on a Mac that is Touch ID, which no test can
// press. Chrome has one of its own for tests, a virtual authenticator, which its DevTools switch on (the protocol's
// WebAuthn domain): the reader finds the Chrome that Maestro started. Two things shape it:
//   - Chrome keeps one virtual authenticator for a page, whichever DevTools connection made it, and removes it when
//     any connection to that page closes. Maestro opens and closes one for most of its steps. So the authenticator
//     is made at the touch, while Maestro waits for the flow's script and closes nothing, and its passkeys are kept
//     here and given to it again.
//   - A page asks for a passkey when its button is pressed, before the touch. So the page's request waits for the
//     finger (`hold`, below), as it would at a real reader, and goes to Chrome when the reader is touched.
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** How long a finger stays on the reader, for the page to ask and be answered. */
const seconds = 8;

/** Given to a page before its own code runs: a request for a passkey goes to Chrome only while a finger is on the
 * reader, and waits for one otherwise. So it never reaches the computer's own reader (a Mac would show its Touch ID
 * prompt on the developer's screen). Not the passkeys a sign-in page offers by itself in a field's autofill
 * (`mediation: "conditional"`): those ask no finger until one is chosen. */
const hold = `(() => {
  if (window.__reader) return;
  const reader = (window.__reader = { waiting: [], down: false });
  reader.touch = () => {
    reader.down = true;
    for (const go of reader.waiting.splice(0)) go();
  };
  reader.lift = () => {
    reader.down = false;
  };
  for (const method of ["create", "get"]) {
    const ask = CredentialsContainer.prototype[method];
    CredentialsContainer.prototype[method] = async function (options) {
      const finger = options && options.publicKey && options.mediation !== "conditional";
      if (finger && !reader.down) {
        await new Promise((go) => reader.waiting.push(go));
      }
      return ask.call(this, options);
    };
  }
})()`;

/** Where the DevTools of the Chrome under this process listen. Maestro starts Chrome through Selenium, which has it
 * take a free port (--remote-debugging-port=0); Chrome writes the port in its profile, in DevToolsActivePort. */
async function devTools(): Promise<number | undefined> {
  const { stdout } = await execFileAsync("ps", ["-A", "-ww", "-o", "pid=,ppid=,command="], {
    maxBuffer: 64 * 1024 * 1024,
  });
  const processes = [...stdout.matchAll(/^\s*(\d+)\s+(\d+)\s+(.*)$/gm)].map(
    ([, pid, parent, command]) => ({ pid: Number(pid), parent: Number(parent), command }),
  );
  const parents = new Map(processes.map(({ pid, parent }) => [pid, parent]));
  const ours = (pid: number): boolean => {
    for (let at = pid, steps = 0; at > 1 && steps < 32; at = parents.get(at) ?? 0, steps++) {
      if (at === process.pid) {
        return true;
      }
    }
    return false;
  };
  for (const { pid, command } of processes) {
    const profile = /--user-data-dir=(\S+)/.exec(command)?.[1];
    // The browser itself: its helpers (--type=renderer, …) carry the same profile.
    if (
      profile &&
      command.includes("--remote-debugging-port=") &&
      !command.includes("--type=") &&
      ours(pid)
    ) {
      const file = join(profile, "DevToolsActivePort");
      if (existsSync(file)) {
        return Number(readFileSync(file, "utf8").split("\n")[0]);
      }
    }
  }
  return undefined;
}

/** A passkey as Chrome's virtual authenticator holds it, private key and all. */
type Credential = { credentialId: string };
/** A DevTools message, as far as the reader reads one: the answer to a command, or an event. */
type Reply = {
  id?: number;
  method?: string;
  params?: { credential?: Credential };
  result?: { authenticatorId?: string; result?: { value?: unknown } };
  error?: { message: string };
};
/** What the reader sends with a command. */
type Params = {
  source?: string;
  expression?: string;
  returnByValue?: boolean;
  options?: {
    protocol: string;
    transport: string;
    hasResidentKey: boolean;
    hasUserVerification: boolean;
    isUserVerified: boolean;
    automaticPresenceSimulation: boolean;
  };
  authenticatorId?: string;
  credential?: Credential;
};
type Target = { id: string; type: string; webSocketDebuggerUrl: string };

function isTarget(value: unknown): value is Target {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "type" in value &&
    typeof value.type === "string" &&
    "webSocketDebuggerUrl" in value &&
    typeof value.webSocketDebuggerUrl === "string"
  );
}

/** What Chrome's DevTools can open: its pages among them. */
async function targets(port: number): Promise<Array<Target>> {
  const list: unknown = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  return Array.isArray(list) ? list.filter(isTarget) : [];
}

/** One page, on a DevTools connection that stays open for the flow. `passkeys` are the device's, not the page's:
 * every page's reader has them. */
async function attach(address: string, passkeys: Map<string, Credential>) {
  const socket = new WebSocket(address);
  await new Promise<void>((resolve, reject) => {
    socket.addEventListener("open", () => resolve(), { once: true });
    socket.addEventListener("error", () => reject(new Error(`No DevTools at ${address}`)), {
      once: true,
    });
  });
  let sent = 0;
  const replies = new Map<number, (reply: Reply) => void>();
  /** Told when the page was given a passkey, or made one. */
  let answered: (() => void) | undefined;
  socket.addEventListener("message", ({ data }) => {
    // The message is Chrome's (its DevTools protocol).
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const reply = JSON.parse(String(data)) as Reply;
    if (reply.id !== undefined) {
      replies.get(reply.id)?.(reply);
      replies.delete(reply.id);
    } else if (
      reply.method === "WebAuthn.credentialAdded" ||
      reply.method === "WebAuthn.credentialAsserted"
    ) {
      const used = reply.params?.credential;
      if (used) {
        passkeys.set(used.credentialId, used);
      }
      answered?.();
    }
  });
  const send = (method: string, params: Params = {}) =>
    new Promise<NonNullable<Reply["result"]>>((resolve, reject) => {
      const id = ++sent;
      replies.set(id, ({ result, error }) => {
        if (error) {
          reject(new Error(`${method}: ${error.message}`));
        } else {
          resolve(result ?? {});
        }
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  // The page's requests wait for the finger: in each document to come (which Chrome does only for a connection
  // that has asked for the page's events), and in the one that is open.
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: hold });
  await send("Runtime.evaluate", { expression: hold });
  return {
    open: () => socket.readyState === WebSocket.OPEN,
    close: () => socket.close(),
    /** A finger on the reader: a virtual authenticator that keeps passkeys (resident keys) and verifies its user, as
     * the platform's own does, made with the device's passkeys and present for the page's request. Whether the
     * page was given a passkey, or made one, and if not, what the page was doing. */
    async touch(): Promise<{ given: boolean; page: string }> {
      const given = new Promise<boolean>((resolve) => {
        answered = () => resolve(true);
      });
      try {
        await send("WebAuthn.enable");
        const { authenticatorId } = await send("WebAuthn.addVirtualAuthenticator", {
          options: {
            protocol: "ctap2",
            transport: "internal",
            hasResidentKey: true,
            hasUserVerification: true,
            isUserVerified: true,
            automaticPresenceSimulation: true,
          },
        });
        for (const credential of passkeys.values()) {
          await send("WebAuthn.addCredential", { authenticatorId, credential });
        }
        const { result: page } = await send("Runtime.evaluate", {
          expression: `window.__reader
            ? (window.__reader.waiting.length + " request(s) waiting at " + location.href)
            : ("no hold in the page at " + location.href)`,
          returnByValue: true,
        });
        await send("Runtime.evaluate", {
          expression: "window.__reader && window.__reader.touch()",
        });
        const was = await Promise.race([given, sleep(seconds * 1000).then(() => false)]);
        // Chrome says a passkey was used before it has answered the page: the finger stays a moment longer.
        await sleep(500);
        return { given: was, page: typeof page?.value === "string" ? page.value : "" };
      } finally {
        answered = undefined;
        // The finger lifts: a request that comes now waits for the next touch, and then the reader goes.
        await send("Runtime.evaluate", {
          expression: "window.__reader && window.__reader.lift()",
        }).catch(() => {});
        await send("WebAuthn.disable").catch(() => {});
      }
    },
  };
}

/** What a touch came to: whether the reader knows a passkey was given, and what it has to say. */
type Touch = { given: boolean; said: string };
type Reader = { touch: () => Promise<Touch>; close: () => Promise<void> };

/** The reader of the Chrome that this process's Maestro starts, whenever it does, for each page it opens. */
function browserReader(): Reader {
  const pages = new Map<string, Awaited<ReturnType<typeof attach>>>();
  const passkeys = new Map<string, Credential>();
  let closed = false;
  const watching = (async () => {
    while (!closed) {
      try {
        const port = await devTools();
        for (const { id, type, webSocketDebuggerUrl } of port ? await targets(port) : []) {
          const key = `${port}/${id}`;
          if (type === "page" && !pages.get(key)?.open()) {
            pages.set(key, await attach(webSocketDebuggerUrl, passkeys));
          }
        }
      } catch {
        // Chrome is starting, or has gone: looked at again.
      }
      await sleep(200);
    }
  })();
  return {
    async touch() {
      const open = [...pages.values()].filter((page) => page.open());
      const touched = await Promise.all(open.map((page) => page.touch()));
      const given = touched.some((page) => page.given);
      return {
        given,
        said: given
          ? "A passkey was given."
          : `No page was given a passkey: ${touched.map(({ page }) => page).join("; ") || "no page is open"}.`,
      };
    },
    async close() {
      closed = true;
      await watching;
      for (const page of pages.values()) {
        page.close();
      }
    },
  };
}

/** Where a flow runs when not in a browser: the simulator or the emulator its phone app is on. */
export type Phone = { platform: "ios" | "android"; id: string };

/** The iOS simulator's Face ID and Touch ID. Apple's Simulator app works them from its Features menu, by these
 * notifications to the simulator: a command can send them too. */
const simulatorHears = (udid: string, ...notice: Array<string>) =>
  execFileAsync("xcrun", ["simctl", "spawn", udid, "notifyutil", ...notice]);

/** A phone's own reader. iOS gives a passkey to a face or a finger the phone knows: the simulator is told it knows
 * one (until it starts again), and at a touch, that it sees it. An Android emulator's passkeys are kept by the
 * example's own keeper (native/android/keeper), which asks for none: there the reader only clears what an earlier
 * run left on the screen. What the app then gets, the flow checks. */
async function phoneReader({ platform, id }: Phone): Promise<Reader> {
  if (platform === "ios") {
    await simulatorHears(id, "-s", "com.apple.BiometricKit.enrollmentChanged", "1");
    await simulatorHears(id, "-p", "com.apple.BiometricKit.enrollmentChanged");
  } else {
    // A run that stopped at Android's sheet for a passkey leaves it up, alone in the app's place: the app then
    // never shows again. The sheet's own app is stopped.
    await execFileAsync("adb", [
      "-s",
      id,
      "shell",
      "am",
      "force-stop",
      "com.android.credentialmanager",
    ]);
  }
  return {
    async touch() {
      if (platform !== "ios") {
        return { given: true, said: "The emulator's keeper asks for no finger." };
      }
      // An iPhone has one or the other: a face (pearl) or a finger. iOS starts looking a moment after its sheet
      // shows, later on a simulator that has just started, and a face shown before that is lost: it stays for
      // three seconds.
      for (let second = 0; second < 4; second++) {
        if (second > 0) {
          await sleep(1000);
        }
        await simulatorHears(id, "-p", "com.apple.BiometricKit_Sim.pearl.match");
        await simulatorHears(id, "-p", "com.apple.BiometricKit_Sim.fingerTouch.match");
      }
      return { given: true, said: "The simulator saw its face." };
    },
    async close() {},
  };
}

/** Starts the reader of the device a flow runs on: Maestro's own Chrome, or a phone's. Its address is given to
 * the flow as READER. */
export async function startReader(
  phone?: Phone,
): Promise<{ url: string; close: () => Promise<void> }> {
  const reader = phone ? await phoneReader(phone) : browserReader();
  const server = createServer((request, response) => {
    if (request.method !== "POST" || request.url !== "/touch") {
      response.writeHead(404).end();
      return;
    }
    void reader.touch().then(
      ({ given, said }) => {
        response.writeHead(given ? 200 : 409).end(said);
      },
      (error: unknown) => {
        response.writeHead(500).end(String(error));
      },
    );
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  return {
    url: `http://127.0.0.1:${typeof address === "object" && address !== null ? address.port : 0}`,
    async close() {
      await reader.close();
      await new Promise((resolve) => {
        server.close(resolve);
      });
    },
  };
}
