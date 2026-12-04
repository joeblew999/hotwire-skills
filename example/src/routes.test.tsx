import { Hono } from "hono";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { CloudEnv, TypedHandler } from "void";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

// What the server owes Turbo and the phone apps, asked of the app's routes (routes/). Tests run in Node
// (Void's testing guide): D1, the live stream and Better Auth are replaced by in-memory fakes, with just the
// queries src/messages.ts makes, a D1 bookmark that each write moves on, and the auth calls the routes make.

type Row = { id: string; body: string; at: number };

type Passkey = { id: string; name: string; deviceType: string; backedUp: boolean };
/** Signed in with a code unless it says otherwise: its address is proven. */
type User = { id: string; email: string; name: string };

const state = vi.hoisted(() => ({
  rows: [] as Array<Row>,
  published: [] as Array<{ topic: string; payload: unknown }>,
  user: null as User | null,
  passkeys: [] as Array<Passkey>,
  codesSent: [] as Array<unknown>,
  limited: false,
  signedOut: 0,
  deleted: 0,
  /** The session is older than a day: Better Auth refuses to delete the account. */
  stale: false,
  /** What the guide's pages asked GitHub for, and whether GitHub answers. */
  asked: [] as Array<string>,
  gitHubDown: false,
  env: { APPLE_TEAM_ID: "TEAM123456", ANDROID_SHA256_FINGERPRINT: undefined as string | undefined },
}));

vi.mock("void/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        orderBy: () => ({
          limit: async (n: number) => [...state.rows].sort((a, b) => b.at - a.at).slice(0, n),
        }),
      }),
    }),
    $count: async () => state.rows.length,
    insert: () => ({
      values: async (row: Row) => {
        state.rows.push(row);
      },
    }),
  },
  desc: () => undefined,
  eq: () => undefined,
  getBookmark: () => `bookmark-${state.rows.length}`,
}));

// Better Auth as the routes call it: the code through its routes under /api/auth, where its rate limit is
// (`state.limited` answers as the limit does), and the rest through its API. Its routes take JSON only. The right code
// is 123456 and sets the session cookie; a wrong one fails with Better Auth's message. Deleting the account ends the
// session, unless the session is `state.stale`.
vi.mock("void/auth", () => {
  const send = "/api/auth/email-otp/send-verification-otp";
  const signIn = "/api/auth/sign-in/email-otp";
  const remove = "/api/auth/delete-user";
  const handler = async (request: Request) => {
    const path = new URL(request.url).pathname;
    if (![send, signIn, remove].includes(path) || request.method !== "POST") {
      return new Response("Not Found", { status: 404 });
    }
    if (request.headers.get("Content-Type") !== "application/json") {
      return new Response("Unsupported Media Type", { status: 415 });
    }
    if (state.limited) {
      return Response.json(
        { message: "Too many requests. Please try again later." },
        { status: 429 },
      );
    }
    const body: unknown = await request.json();
    if (path === remove) {
      if (state.stale) {
        return Response.json({ message: "Sign in again to delete your account." }, { status: 403 });
      }
      state.deleted += 1;
      return Response.json(
        { success: true, message: "User deleted" },
        { headers: { "Set-Cookie": "better-auth.session_token=; Max-Age=0; Path=/" } },
      );
    }
    if (path === send) {
      state.codesSent.push(body);
      return Response.json({ success: true });
    }
    const right =
      typeof body === "object" && body !== null && "otp" in body && body.otp === "123456";
    return right
      ? Response.json(
          { token: "t1" },
          { headers: { "Set-Cookie": "better-auth.session_token=t1; Path=/; HttpOnly" } },
        )
      : Response.json({ message: "Invalid OTP", code: "INVALID_OTP" }, { status: 400 });
  };
  const api = {
    signOut: async () => {
      state.signedOut += 1;
    },
    listPasskeys: async () => state.passkeys,
    updatePasskey: async ({ body }: { body: { id: string; name: string } }) => {
      const passkey = state.passkeys.find((item) => item.id === body.id);
      if (!passkey) {
        throw new Error("no passkey");
      }
      passkey.name = body.name;
      return { passkey };
    },
    deletePasskey: async ({ body }: { body: { id: string } }) => {
      if (!state.passkeys.some((item) => item.id === body.id)) {
        throw new Error("no passkey");
      }
      state.passkeys = state.passkeys.filter((item) => item.id !== body.id);
    },
  };
  return {
    getAuth: () => ({ api, handler }),
    getUser: () => state.user,
    getSession: () => (state.user ? { session: { id: "s1", userId: state.user.id } } : null),
    // As Void's own: signed out, it throws the redirect it was given, 302 for a page and 303 for a form.
    requireAuth: (c: Context, options?: { throwRedirect?: string }) => {
      if (!state.user) {
        const status = c.req.method === "GET" || c.req.method === "HEAD" ? 302 : 303;
        throw options?.throwRedirect === undefined
          ? new HTTPException(401, { message: "Unauthorized" })
          : new HTTPException(status, { res: c.redirect(options.throwRedirect, status) });
      }
      return state.user;
    },
  };
});

vi.mock("void/env", () => ({ env: state.env }));

// GitHub, as the guide's pages ask it (src/guide.ts): the markdown files of the repository's docs/ folder.
const guideFiles = new Map([
  [
    "README.md",
    [
      "# Hotwire on Void: the guide",
      "",
      "1. [Getting started](getting-started.md): create an app",
      "2. [Signing in](sign-in.md#passkeys): email codes and passkeys",
      "",
      "Its skill is [`skills/hotwire/SKILL.md`](skills/hotwire/SKILL.md); see the [README](../README.md).",
    ].join("\n"),
  ],
  [
    "getting-started.md",
    [
      "# Getting started",
      "",
      "## What is where",
      "",
      "The app is [`example/`](../example), on [Void](https://void.cloud). Back to [the guide](README.md),",
      "or [below](#what-is-where).",
      "",
      "| Command | Does |",
      "|---|---|",
      "| `vp dev` | Runs it |",
    ].join("\n"),
  ],
]);
vi.stubGlobal("fetch", async (url: string) => {
  state.asked.push(url);
  const folder = "https://raw.githubusercontent.com/joeblew999/hotwire-skills/main/docs/";
  const file = url.startsWith(folder) ? guideFiles.get(url.slice(folder.length)) : undefined;
  if (state.gitHubDown) {
    return new Response("Service Unavailable", { status: 503 });
  }
  return file === undefined ? new Response("404: Not Found", { status: 404 }) : new Response(file);
});

vi.mock("void/live", () => ({
  defineLiveStream: () => ({
    publish: async (topic: string, payload: unknown) => {
      state.published.push({ topic, payload });
    },
  }),
}));

// The app as Void serves it: each file in routes/ on the address its path gives it (index is its folder, [id] a
// parameter), a handler's answer sent on as Void sends it, and Void's renderer (src/main.ssr.tsx) for every other
// address. The files are loaded here, after the fakes above are in place.
const isResponse = (value: unknown): value is Response =>
  typeof value === "object" && value !== null && "status" in value && "headers" in value;
function address(file: string): string {
  const segments = file
    .slice("../routes/".length)
    .replace(/\.tsx?$/, "")
    .split("/");
  if (segments.some((segment) => /^[_(]|^\[\.\.\./.test(segment))) {
    throw new Error(`${file}: a kind of route file this test's app does not serve yet.`);
  }
  if (segments.at(-1) === "index") {
    segments.pop();
  }
  return `/${segments.map((segment) => segment.replace(/^\[(.+)\]$/, ":$1")).join("/")}`;
}
const app = new Hono<CloudEnv>();
/** Each address the app serves, as "GET /about". */
const served: Array<string> = [];
const files = import.meta.glob<Record<string, TypedHandler | undefined>>(
  "../routes/**/*.{ts,tsx}",
  {
    exhaustive: true,
  },
);
// A fixed segment before a parameter, as Void orders them.
const order = (file: string) => file.replaceAll("[", "~");
for (const file of Object.keys(files).sort((a, b) => (order(a) < order(b) ? -1 : 1))) {
  const module = await files[file]();
  for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
    const handler = module[method];
    if (handler) {
      served.push(`${method} ${address(file)}`);
      app.on(method, address(file), async (c) => {
        const answer = await handler(c);
        if (isResponse(answer)) {
          return answer;
        }
        if (typeof answer === "string") {
          return c.html(answer);
        }
        return answer === null || answer === undefined ? c.body(null, 204) : c.json(answer);
      });
    }
  }
}
const render = (await import("./main.ssr.tsx")).default;
app.notFound((c) => render(c, { css: "", preloads: "", body: "" }));

const TURBO_STREAM = "text/vnd.turbo-stream.html";
const NATIVE = "Mozilla/5.0 Hotwire Native iOS; Turbo Native iOS; bridge-components: [button];";
const ada: User = { id: "u1", email: "ada@example.com", name: "Ada" };

function post(fields: Record<string, string>, headers: Record<string, string> = {}) {
  return app.request("/messages", { method: "POST", body: new URLSearchParams(fields), headers });
}

function form(path: string, fields: Record<string, string>, headers: Record<string, string> = {}) {
  return app.request(path, { method: "POST", body: new URLSearchParams(fields), headers });
}

async function page(path: string, headers: Record<string, string> = {}) {
  return (await app.request(path, { headers })).text();
}

beforeEach(() => {
  state.rows.length = 0;
  state.published.length = 0;
  state.user = null;
  state.passkeys = [];
  state.codesSent.length = 0;
  state.limited = false;
  state.signedOut = 0;
  state.deleted = 0;
  state.stale = false;
  state.asked.length = 0;
  state.gitHubDown = false;
  state.env.ANDROID_SHA256_FINGERPRINT = undefined;
});

describe("pages", () => {
  it("renders the document with the bundle's tags in <head>, tracked", async () => {
    const response = await app.request("/");
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html.startsWith("<!doctype html>")).toBe(true);
    // On a dev server, and here: Vite's client and the entry as it is.
    const [head] = html.split("</head>");
    expect(head).toContain(
      '<script type="module" src="/@vite/client" data-turbo-track="reload"></script>' +
        '<script type="module" src="/src/main.client.ts" data-turbo-track="reload"></script>',
    );
    expect(head).toContain('<meta name="turbo-refresh-method" content="morph"/>');
    // And the entry's CSS, in the page itself, before the scripts: the <style> Vite's client takes as its own, so
    // the first paint has its styles.
    const styles = head?.indexOf('<style data-vite-dev-id="') ?? -1;
    expect(styles).toBeGreaterThan(-1);
    expect(head).toMatch(/<style data-vite-dev-id="[^"]*\/src\/app\.css">/);
    expect(styles).toBeLessThan(head?.indexOf("/@vite/client") ?? -1);
  });

  it("loads the built bundle from Vite's manifest: its CSS, the chunks it imports, and its script", async () => {
    const manifest = {
      "src/main.client.ts": {
        file: "assets/main.client-1.js",
        css: ["assets/main-1.css"],
        imports: ["_turbo-1.js"],
      },
      "_turbo-1.js": { file: "assets/turbo-1.js", css: ["assets/turbo-1.css"] },
      "src/other.ts": { file: "assets/other-1.js" },
    };
    const asked: Array<string> = [];
    const ASSETS = {
      fetch: async (request: Request) => {
        asked.push(new URL(request.url).pathname);
        return Response.json(manifest);
      },
    };
    vi.stubEnv("DEV", false);
    try {
      const [head] = (await (await app.request("/", {}, { ASSETS })).text()).split("</head>");
      expect(head).toContain(
        '<link rel="stylesheet" href="/assets/main-1.css" data-turbo-track="reload"/>',
      );
      expect(head).toContain(
        '<link rel="stylesheet" href="/assets/turbo-1.css" data-turbo-track="reload"/>',
      );
      expect(head).toContain(
        '<link rel="modulepreload" href="/assets/turbo-1.js" data-turbo-track="reload"/>',
      );
      expect(head).toContain(
        '<script type="module" src="/assets/main.client-1.js" data-turbo-track="reload"></script>',
      );
      expect(head).not.toContain("other-1.js");
      expect(head).not.toContain("/@vite/client");
      // Read once: the next page asks for no manifest.
      await app.request("/about", {}, { ASSETS });
      expect(asked).toEqual(["/.vite/manifest.json"]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("says in its footer where it was served from and at which D1 bookmark", async () => {
    state.user = ada;
    await post({ body: "one" }, { Accept: TURBO_STREAM });
    const html = await (await app.request("/")).text();
    expect(html).toContain('<footer id="edge"');
    expect(html).toMatch(/<span class="badge badge-ghost badge-sm">local<\/span>/);
    expect(html).toContain("<code>bookmark-1</code>");
  });

  it("follows the messages topic and lazy-loads the stats frame", async () => {
    const html = await (await app.request("/")).text();
    expect(html).toContain('<turbo-live-stream-source topic="messages">');
    expect(html).toContain('<turbo-frame id="stats" src="/stats" loading="lazy">');
  });

  it("leaves out the web navbar in the phone apps", async () => {
    const web = await (await app.request("/")).text();
    const native = await (await app.request("/", { headers: { "User-Agent": NATIVE } })).text();
    expect(web).toContain("<nav");
    expect(native).not.toContain("<nav");
  });

  it("marks the page it is on in the navbar and the dock", async () => {
    const about = await (await app.request("/about")).text();
    // Twice: the navbar's link and the dock's. The messages' links are not marked.
    expect(about.match(/<a href="\/about"[^>]*aria-current="page"/g)).toHaveLength(2);
    expect(about).not.toMatch(/<a href="\/"[^>]*aria-current/);
    state.user = ada;
    const form = await (await app.request("/messages/new")).text();
    expect(form.match(/<a href="\/"[^>]*aria-current="page"/g)).toHaveLength(2);
  });

  it("answers an unknown path with 404 in the layout", async () => {
    const response = await app.request("/nope");
    expect(response.status).toBe(404);
    expect(await response.text()).toContain("That page does not exist.");
  });
});

describe("the inline form (Turbo Streams)", () => {
  beforeEach(() => {
    state.user = ada;
  });

  it("prepends the message, replaces the form, and broadcasts the prepend", async () => {
    const response = await post({ body: "hello" }, { Accept: `${TURBO_STREAM}, text/html` });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain(TURBO_STREAM);
    const streams = await response.text();
    expect(streams).toMatch(
      /^<turbo-stream action="prepend" target="messages"><template><li id="message_/,
    );
    expect(streams).toContain('<turbo-stream action="replace" target="message_form">');
    // The edge footer, with the bookmark after the write.
    expect(streams).toMatch(
      /<turbo-stream action="replace" target="edge"><template><footer id="edge"[^]*bookmark-1/,
    );

    expect(state.published).toHaveLength(1);
    expect(state.published[0].topic).toBe("messages");
    expect(String(state.published[0].payload)).toContain('<turbo-stream action="prepend"');
  });

  it("shows a signed-in author's name, and never their email address, which a code sign-in leaves alone", async () => {
    state.user = { id: "u1", email: "ada@example.com", name: "" };
    const unnamed = await (await post({ body: "one" }, { Accept: TURBO_STREAM })).text();
    expect(unnamed).not.toContain("ada@example.com");
    expect(unnamed).not.toContain("badge-xs");
    state.user = { id: "u1", email: "ada@example.com", name: "Ada" };
    const named = await (await post({ body: "two" }, { Accept: TURBO_STREAM })).text();
    expect(named).toContain('<span class="badge badge-ghost badge-xs">Ada</span>');
    expect(String(state.published.at(-1)?.payload)).not.toContain("ada@example.com");
  });

  it("answers an empty message with 422 and the form with its error", async () => {
    const response = await post({ body: " " }, { Accept: TURBO_STREAM });
    expect(response.status).toBe(422);
    expect(response.headers.get("Content-Type")).toContain(TURBO_STREAM);
    expect(await response.text()).toContain("Write something first.");
    expect(state.published).toHaveLength(0);
  });
});

describe("the form on its own page (redirects)", () => {
  beforeEach(() => {
    state.user = ada;
  });

  it("redirects a browser to the messages with 303", async () => {
    const response = await post({ body: "hi", standalone: "1" }, { Accept: TURBO_STREAM });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/");
  });

  it("tells the phone apps to close the modal and refresh the screen under it", async () => {
    const response = await post({ body: "hi", standalone: "1" }, { "User-Agent": NATIVE });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/refresh_historical_location");
  });

  it("renders the whole page with 422 when the message is empty", async () => {
    const response = await post({ body: "", standalone: "1" });
    expect(response.status).toBe(422);
    const html = await response.text();
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("Write something first.");
  });

  it("answers the historical locations with HTML, which Turbo needs to follow the redirect", async () => {
    for (const action of ["recede", "resume", "refresh"]) {
      const response = await app.request(`/${action}_historical_location`);
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toContain("text/html");
      expect(await response.text()).not.toBe("");
    }
  });
});

describe("a page for a signed-in person (signedIn, src/sign-in.ts)", () => {
  // What anyone may ask, signed out. Every other address the app serves is a signed-in person's: a new route file
  // is one or the other, and says so here.
  const open = [
    "GET /",
    "GET /.well-known/apple-app-site-association",
    "GET /.well-known/assetlinks.json",
    "GET /about",
    "GET /account",
    "POST /account/otp/send",
    "POST /account/otp/verify",
    "POST /account/sign-out",
    "GET /guide",
    "GET /guide/:page",
    "GET /live",
    "POST /live",
    "GET /login",
    "GET /recede_historical_location",
    "GET /refresh_historical_location",
    "GET /resume_historical_location",
    "GET /stats",
    "POST /theme",
  ];

  it("sends a signed-out visitor to sign in, from every address that is not open to anyone", async () => {
    expect(open.filter((route) => !served.includes(route))).toEqual([]);
    const guarded = served.filter((route) => !open.includes(route));
    expect(guarded).toEqual(
      expect.arrayContaining(["POST /messages", "GET /messages/new", "POST /account/delete"]),
    );
    for (const route of guarded) {
      const [method, path] = route.split(" ");
      const response = await app.request(path.replaceAll(/:\w+/g, "x"), { method });
      const location = response.headers.get("Location") ?? "";
      // A page is come back to; a form is not sent again.
      expect([route, response.status, location]).toEqual(
        method === "GET"
          ? [route, 302, `/login?redirect=${encodeURIComponent(path.replaceAll(/:\w+/g, "x"))}`]
          : [route, 303, "/login"],
      );
    }
  });

  it("stores and broadcasts nothing for a signed-out writer", async () => {
    const response = await post({ body: "hello" }, { Accept: TURBO_STREAM });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/login");
    expect(state.rows).toEqual([]);
    expect(state.published).toEqual([]);
  });

  it("gives the phone apps no address to come back to: signing in is a modal over the page they are on", async () => {
    const response = await app.request("/messages/new?draft=1", {
      headers: { "User-Agent": NATIVE },
    });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/login");
    const browser = await app.request("/messages/new?draft=1");
    expect(browser.headers.get("Location")).toBe("/login?redirect=%2Fmessages%2Fnew%3Fdraft%3D1");
  });

  it("shows the messages to anyone, with the way to signing in where the form would be", async () => {
    state.rows.push({ id: "m1", body: "readable", at: 1 });
    const html = await page("/");
    expect(html).toContain("readable");
    expect(html).toContain(
      '<a href="/login" class="btn btn-primary btn-block">Sign in to write a message</a>',
    );
    expect(html).not.toContain('id="message_form"');
    expect(html).not.toContain('href="/messages/new"');
    state.user = ada;
    const signedIn = await page("/");
    expect(signedIn).toContain('id="message_form"');
    expect(signedIn).toContain("Posting as <strong>ada@example.com</strong>");
    expect(signedIn).not.toContain("Sign in to write a message");
  });

  it("comes back from signing in to the page that asked, on this site only", async () => {
    const html = await page("/login?redirect=%2Fmessages%2Fnew");
    expect(html).toContain('<input type="hidden" name="redirect" value="/messages/new"/>');
    expect(html).toContain(
      '<input type="hidden" name="reset_href" value="/login?redirect=%2Fmessages%2Fnew"/>',
    );
    expect(html).toContain('data-bridge--passkey-redirect-url-value="/messages/new"');
    for (const elsewhere of [
      "//evil.example/x",
      "https://evil.example/x",
      String.raw`/\evil.example`,
    ]) {
      const other = await page(`/login?redirect=${encodeURIComponent(elsewhere)}`);
      expect(other).toContain('<input type="hidden" name="redirect" value="/"/>');
    }
    // The phone apps close the modal and reload what is under it, whatever asked.
    const native = await page("/login?redirect=%2Fmessages%2Fnew", { "User-Agent": NATIVE });
    expect(native).toContain(
      '<input type="hidden" name="redirect" value="/refresh_historical_location"/>',
    );
  });

  it("sends someone signed in already straight to the page that asked", async () => {
    state.user = ada;
    const asked = await app.request("/login?redirect=%2Fmessages%2Fnew");
    expect(asked.status).toBe(303);
    expect(asked.headers.get("Location")).toBe("/messages/new");
    const plain = await app.request("/login");
    expect(plain.headers.get("Location")).toBe("/account");
  });

  it("tells someone signed in already so, in the phone apps' modal, with a link that closes it", async () => {
    // No redirect: the modal's own web view would follow it, to a page without Turbo.
    state.user = ada;
    const response = await app.request("/login", { headers: { "User-Agent": NATIVE } });
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("You are signed in as <strong>ada@example.com</strong>.");
    expect(html).toContain(
      '<a href="/refresh_historical_location" class="btn btn-primary">Continue</a>',
    );
    expect(html).not.toContain('id="auth_panel"');
  });
});

describe("the stats frame", () => {
  it("answers a frame request with the frame alone", async () => {
    state.user = ada;
    await post({ body: "one" }, { Accept: TURBO_STREAM });
    const response = await app.request("/stats", { headers: { "Turbo-Frame": "stats" } });
    const html = await response.text();
    expect(html).toMatch(/^<turbo-frame id="stats">/);
    expect(html).not.toContain("<html");
    expect(html).toContain('<div class="stat-value">1</div>');
  });

  it("answers a plain visit with the whole page around the frame", async () => {
    const html = await (await app.request("/stats")).text();
    expect(html).toContain("<!doctype html>");
    expect(html).toContain('<turbo-frame id="stats">');
  });
});

describe("signing in with an email code", () => {
  it("offers a passkey and the email form to a signed-out visitor", async () => {
    const html = await (await app.request("/account")).text();
    expect(html).toContain('id="auth_panel"');
    expect(html).toContain('data-controller="bridge--passkey"');
    // Only a tap asks for a passkey. The page starts no passkey request of its own as it loads (the browser's
    // autofill of passkeys, `autocomplete="… webauthn"`): a tap had to cancel it, and Safari on an iPhone then
    // never showed its passkey sheet.
    expect(html).toContain('data-action="click-&gt;bridge--passkey#authenticate"');
    expect(html).toContain('autocomplete="username"');
    expect(html).not.toContain("webauthn");
    expect(html).toContain('action="/account/otp/send"');
  });

  it("has a sign-in page of its own, which sends the apps back to refresh the screen under its modal", async () => {
    const browser = await (await app.request("/login")).text();
    expect(browser).toContain('<input type="hidden" name="standalone" value="1"/>');
    expect(browser).toContain('<input type="hidden" name="redirect" value="/"/>');
    const native = await (
      await app.request("/login", { headers: { "User-Agent": NATIVE } })
    ).text();
    expect(native).toContain('value="/refresh_historical_location"');
  });

  it("sends a signed-in visitor from the sign-in page to the account", async () => {
    state.user = { id: "u1", email: "ada@example.com", name: "Ada" };
    const response = await app.request("/login");
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/account");
  });

  it("answers a bad address with 422 and the panel with its error, as a stream", async () => {
    const response = await form("/account/otp/send", { email: "nope" }, { Accept: TURBO_STREAM });
    expect(response.status).toBe(422);
    expect(response.headers.get("Content-Type")).toContain(TURBO_STREAM);
    const body = await response.text();
    expect(body).toContain('<turbo-stream action="replace" target="auth_panel">');
    expect(body).toContain("Enter a valid email address.");
    expect(state.codesSent).toEqual([]);
  });

  it("sends a sign-in code and replaces the panel with the code's form", async () => {
    const response = await form(
      "/account/otp/send",
      { email: " Ada@Example.com " },
      { Accept: TURBO_STREAM },
    );
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(state.codesSent).toEqual([{ email: "ada@example.com", type: "sign-in" }]);
    expect(body).toContain('autocomplete="one-time-code"');
    expect(body).toContain('data-controller="otp-input"');
    expect(body).toContain('<input type="hidden" name="email" value="ada@example.com"/>');
  });

  it("answers a wrong code with 422 and Better Auth's message", async () => {
    const response = await form(
      "/account/otp/verify",
      { email: "ada@example.com", otp: "000000" },
      { Accept: TURBO_STREAM },
    );
    expect(response.status).toBe(422);
    expect(await response.text()).toContain("Invalid OTP");
  });

  it("signs in with the right code, with Better Auth's session cookie, and redirects where the form said", async () => {
    const signedIn = await form("/account/otp/verify", {
      email: "ada@example.com",
      otp: "123 456",
      redirect: "/account?tab=keys",
    });
    expect(signedIn.status).toBe(303);
    expect(signedIn.headers.get("Location")).toBe("/account?tab=keys");
    expect(signedIn.headers.get("Set-Cookie")).toContain("better-auth.session_token=t1");
  });

  it("redirects only on this site, as a browser reads the path", async () => {
    for (const redirect of [
      "//evil.example",
      String.raw`/\evil.example`,
      "/\t/evil.example",
      "https://evil.example",
    ]) {
      const response = await form("/account/otp/verify", {
        email: "ada@example.com",
        otp: "123456",
        redirect,
      });
      expect(response.headers.get("Location"), redirect).toBe("/account");
    }
  });

  it("answers Better Auth's rate limit with its message, when a client asks for codes too often", async () => {
    state.limited = true;
    const response = await form(
      "/account/otp/send",
      { email: "ada@example.com" },
      { Accept: TURBO_STREAM },
    );
    expect(response.status).toBe(422);
    expect(await response.text()).toContain("Too many requests. Please try again later.");
    expect(state.codesSent).toEqual([]);
  });

  it("signs out and goes back to the account page", async () => {
    state.user = { id: "u1", email: "ada@example.com", name: "Ada" };
    const response = await form("/account/sign-out", {});
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/account");
    expect(state.signedOut).toBe(1);
  });
});

describe("making an account", () => {
  it("is the email code's alone: the sign-in panel says so, and offers no passkey to sign up with", async () => {
    for (const path of ["/account", "/login"]) {
      const html = await page(path);
      expect(html, path).toContain("the code makes your account");
      expect(html, path).toContain("Sign in with Passkey");
      expect(html, path).not.toContain("Sign up with Passkey");
      expect(html, path).not.toContain("bridge--passkey#signUp");
      // The passkey controller has its own button and message, and nothing of the email form's.
      expect(html, path).not.toContain('data-bridge--passkey-target="email"');
    }
  });

  it("shows an account as verified, with nothing left to confirm", async () => {
    state.user = { id: "u1", email: "ada@example.com", name: "" };
    const html = await page("/account");
    expect(html).toContain("Verified");
    expect(html).not.toContain("Not confirmed");
    expect(html).not.toContain("confirm_panel");
    for (const path of ["/account/confirm/send", "/account/confirm/verify"]) {
      expect((await form(path, { otp: "123456" })).status, path).toBe(404);
    }
  });
});

describe("the guide on the site", () => {
  const onGitHub = "https://github.com/joeblew999/hotwire-skills";

  it("shows the guide's first page at /guide, its links to other pages kept on the site", async () => {
    const html = await page("/guide");
    expect(html).toContain("<title>Hotwire on Void: the guide</title>");
    expect(html).toContain('<h1 id="hotwire-on-void-the-guide">Hotwire on Void: the guide</h1>');
    expect(html).toContain('<a href="/guide/getting-started">Getting started</a>');
    expect(html).toContain('<a href="/guide/sign-in#passkeys">Signing in</a>');
    // What is no page of the guide is the repository's, on GitHub.
    expect(html).toContain(`<a href="${onGitHub}/blob/main/docs/skills/hotwire/SKILL.md">`);
    expect(html).toContain(`<a href="${onGitHub}/blob/main/README.md">README</a>`);
    expect(state.asked).toEqual([
      "https://raw.githubusercontent.com/joeblew999/hotwire-skills/main/docs/README.md",
    ]);
  });

  it("shows a page at /guide/<its name>, as GitHub shows its markdown", async () => {
    const html = await page("/guide/getting-started");
    expect(html).toContain("<title>Getting started</title>");
    expect(html).toContain('<h2 id="what-is-where">What is where</h2>');
    expect(html).toContain("<table>");
    expect(html).toContain("<code>vp dev</code>");
    expect(html).toContain(`<a href="${onGitHub}/blob/main/example"><code>example/</code></a>`);
    expect(html).toContain('<a href="https://void.cloud">Void</a>');
    expect(html).toContain('<a href="/guide">the guide</a>');
    expect(html).toContain('<a href="#what-is-where">below</a>');
    // And the way back to the first page, on every other one.
    expect(html).toContain("All of the guide");
    expect(await page("/guide")).not.toContain("All of the guide");
  });

  it("answers 404 for a page the guide has not, and never asks GitHub for a name that is no page's", async () => {
    expect((await app.request("/guide/no-such-page")).status).toBe(404);
    state.asked.length = 0;
    for (const name of ["README", "sign-in.md", "..%2Fexample%2Fauth", "a%2Fb"]) {
      expect((await app.request(`/guide/${name}`)).status, name).toBe(404);
    }
    expect(state.asked).toEqual([]);
  });

  it("says where the guide is when GitHub does not answer, with 502", async () => {
    state.gitHubDown = true;
    const response = await app.request("/guide/getting-started");
    expect(response.status).toBe(502);
    expect(await response.text()).toContain(`<a href="${onGitHub}/tree/main/docs" class="link">`);
  });

  it("is linked from the navbar and from the About page, which the phone apps show too", async () => {
    expect(await page("/")).toMatch(/<a href="\/guide"[^>]*>Guide<\/a>/);
    expect(await page("/guide")).toMatch(
      /<a href="\/guide" class="menu-active" aria-current="page">Guide<\/a>/,
    );
    const about = await page("/about", { "User-Agent": NATIVE });
    expect(about).toContain('<a href="/guide" class="link">Read the guide</a>');
    expect(about).not.toContain(">Guide</a>");
  });
});

describe("deleting the account", () => {
  const FRAME = { "Turbo-Frame": "delete_account" };

  it("has its link at the foot of the account page, in a frame; signed out there is none", async () => {
    state.user = ada;
    const html = await page("/account");
    const panel = html.slice(html.indexOf('<turbo-frame id="delete_account">'));
    expect(panel).toContain('href="/account/delete"');
    expect(panel).toContain("Delete this account");
    expect(html).not.toContain("Yes, delete my account");

    state.user = null;
    expect(await page("/account")).not.toContain("delete_account");
  });

  it("asks first: in the frame that asked, or on the account page", async () => {
    state.user = ada;
    const frame = await page("/account/delete", FRAME);
    expect(frame.startsWith('<turbo-frame id="delete_account">')).toBe(true);
    // The form leaves the frame: its answer is the signed-out account page.
    expect(frame).toContain(
      '<form action="/account/delete" method="post" data-turbo-frame="_top">',
    );
    expect(frame).toContain("Yes, delete my account");
    expect(frame).toContain('<a href="/account"');

    const whole = await page("/account/delete");
    expect(whole).toContain("<html");
    expect(whole).toContain("Signed in as");
    expect(whole).toContain("Yes, delete my account");
  });

  it("deletes through Better Auth's route, signs the browser out, and goes back to the account page", async () => {
    state.user = ada;
    const response = await form("/account/delete", {}, { Accept: TURBO_STREAM });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/account");
    expect(state.deleted).toBe(1);
    expect(response.headers.get("Set-Cookie")).toContain("Max-Age=0");
  });

  it("says a refusal where the question was, with 422: as a stream, or on the account page", async () => {
    state.user = ada;
    state.stale = true;
    const stream = await form("/account/delete", {}, { Accept: TURBO_STREAM });
    expect(stream.status).toBe(422);
    const body = await stream.text();
    expect(body).toContain('<turbo-stream action="replace" target="delete_account">');
    expect(body).toContain("Sign in again to delete your account.");
    expect(body).toContain("Yes, delete my account");

    const whole = await form("/account/delete", {});
    expect(whole.status).toBe(422);
    expect(await whole.text()).toContain("Sign in again to delete your account.");
    expect(state.deleted).toBe(0);
  });

  it("signed out, asks nothing and deletes nothing: signing in first", async () => {
    const asked = await app.request("/account/delete");
    expect(asked.status).toBe(302);
    expect(asked.headers.get("Location")).toBe("/login?redirect=%2Faccount%2Fdelete");
    const sent = await form("/account/delete", {});
    expect(sent.status).toBe(303);
    expect(sent.headers.get("Location")).toBe("/login");
    expect(state.deleted).toBe(0);
  });
});

describe("the account's passkeys", () => {
  beforeEach(() => {
    state.user = { id: "u1", email: "ada@example.com", name: "Ada" };
    state.passkeys = [{ id: "pk1", name: "Laptop", deviceType: "multiDevice", backedUp: true }];
  });

  it("lists them, and follows the user's own topic for changes from other devices", async () => {
    const html = await (await app.request("/account")).text();
    expect(html).toContain("Signed in as <strong>ada@example.com</strong>");
    expect(html).toContain('<turbo-live-stream-source topic="user:u1">');
    expect(html).toContain('<li id="passkey_pk1"');
    expect(html).not.toContain('id="auth_panel"');
  });

  it("renames one in place and tells the user's other pages", async () => {
    const response = await form(
      "/account/passkeys/pk1",
      { name: "Phone" },
      { Accept: TURBO_STREAM },
    );
    const body = await response.text();
    expect(body).toContain('<turbo-stream action="replace" target="passkey_pk1">');
    expect(body).toContain("Phone");
    expect(state.published.map(({ topic }) => topic)).toEqual(["user:u1"]);
  });

  it("answers an empty name with 422 and the rename form with its error", async () => {
    const response = await form("/account/passkeys/pk1", { name: " " }, { Accept: TURBO_STREAM });
    expect(response.status).toBe(422);
    expect(await response.text()).toContain("Write a name first.");
  });

  it("removes the last one and shows the empty list", async () => {
    const response = await form("/account/passkeys/pk1/delete", {}, { Accept: TURBO_STREAM });
    const body = await response.text();
    expect(body).toContain('<turbo-stream action="replace" target="passkeys">');
    expect(body).toContain("No passkeys yet.");
    expect(state.passkeys).toEqual([]);
  });

  it("answers the list's frame with the frame alone, and a plain visit with the account page", async () => {
    const frame = await (
      await app.request("/account/passkeys", { headers: { "Turbo-Frame": "passkeys" } })
    ).text();
    expect(frame).toMatch(/^<turbo-frame id="passkeys">/);
    expect(frame).toContain('<li id="passkey_pk1"');
    const page = await (await app.request("/account/passkeys")).text();
    expect(page).toContain("<!doctype html>");
    expect(page).toContain('<turbo-frame id="passkeys">');
  });

  it("answers the rename frame with its form alone, a plain visit with the page, and an unknown one with 404", async () => {
    const frame = await (
      await app.request("/account/passkeys/pk1/edit", {
        headers: { "Turbo-Frame": "passkey_pk1_frame" },
      })
    ).text();
    expect(frame).toMatch(/^<turbo-frame id="passkey_pk1_frame"/);
    expect(frame).toContain('value="Laptop"');
    const page = await (await app.request("/account/passkeys/pk1/edit")).text();
    expect(page).toContain("<!doctype html>");
    const unknown = await app.request("/account/passkeys/nope/edit");
    expect(unknown.status).toBe(404);
  });

  it("drops a passkey another device removed, when this page renames or removes it", async () => {
    state.passkeys = [{ id: "pk2", name: "Phone", deviceType: "singleDevice", backedUp: false }];
    const renamed = await form("/account/passkeys/pk1", { name: "Desk" }, { Accept: TURBO_STREAM });
    expect(renamed.status).toBe(200);
    expect(await renamed.text()).toBe(
      '<turbo-stream action="remove" target="passkey_pk1"></turbo-stream>',
    );
    state.passkeys = [];
    const removed = await form("/account/passkeys/pk1/delete", {}, { Accept: TURBO_STREAM });
    expect(removed.status).toBe(200);
    expect(await removed.text()).toContain("No passkeys yet.");
  });
});

// The Digital Asset Links file for the Android app, signed with these certificates.
const assetLinks = (fingerprints: Array<string>) => [
  {
    relation: [
      "delegate_permission/common.handle_all_urls",
      "delegate_permission/common.get_login_creds",
    ],
    target: {
      namespace: "android_app",
      package_name: "dev.hotwireskills.example",
      sha256_cert_fingerprints: fingerprints,
    },
  },
];

describe("the bridge components (joemasilotti/bridge-components)", () => {
  it("gives the messages a native New button and search bar, and the web a search field that filters them", async () => {
    state.user = ada;
    await post({ body: "findable" }, { Accept: TURBO_STREAM });
    const html = await page("/");
    expect(html).toContain('data-controller="bridge--button" data-bridge-title="New"');
    expect(html).toContain('data-controller="message-filter"');
    expect(html).toContain(
      'data-action="bridge--search:queried@window-&gt;message-filter#queried"',
    );
    expect(html).toMatch(/<label class="input input-sm w-full" data-controller="bridge--search">/);
    expect(html).toMatch(
      /<li id="message_[^"]+" class="list-row" data-message-filter-target="item" data-text="findable">/,
    );
    // The message has the row to itself, and its time is under it: a long one leaves no room beside it.
    expect(html).toMatch(
      /<span class="list-col-grow">findable<\/span><div class="list-col-wrap flex items-center gap-2">/,
    );
    expect(html).toContain('data-message-filter-target="empty" hidden=""');
  });

  it("taps the phone on sending, and sends the form on its own page from the native top bar", async () => {
    state.user = ada;
    const inline = await page("/");
    expect(inline).toContain('data-controller="reset-form bridge--haptic"');
    expect(inline).toContain("turbo:submit-start-&gt;bridge--haptic#vibrate");
    const standalone = await page("/messages/new");
    expect(standalone).toContain('data-controller="reset-form bridge--haptic bridge--form"');
    expect(standalone).toContain("turbo:submit-start-&gt;bridge--form#submitStart");
    expect(standalone).toContain("turbo:submit-end-&gt;bridge--form#submitEnd");
    expect(standalone).toContain('data-bridge--form-target="submit"');
  });

  it("gives the account a native menu whose Sign out asks first", async () => {
    state.user = { id: "u1", email: "ada@example.com", name: "Ada" };
    const html = await page("/account");
    expect(html).toContain(
      '<form action="/account/sign-out" method="post" data-controller="bridge--menu">',
    );
    expect(html).toContain('data-bridge--menu-target="item" data-bridge-title="Sign out"');
    expect(html).toContain('data-controller="bridge--alert" data-action="bridge--alert#show"');
  });

  it("gives the About page a native share button, and a review prompt that only the apps show", async () => {
    const html = await page("/about");
    expect(html).toContain('<div data-controller="bridge--share"></div>');
    expect(html).toContain(
      'data-controller="bridge--review-prompt" data-action="bridge--review-prompt#prompt"',
    );
  });

  // The apps' own "session" component (controllers/bridge/session_controller.ts): an app loads its other tabs again
  // when a page is for someone else than the page before it was.
  it("tells the apps on every page whom it is for, and that it is for no one", async () => {
    for (const path of ["/", "/about", "/account", "/login"]) {
      expect(await page(path)).toContain(
        '<meta data-controller="bridge--session" data-bridge--session-user-value=""/>',
      );
    }
    state.user = ada;
    for (const path of ["/", "/about", "/account", "/messages/new"]) {
      expect(await page(path)).toContain(
        '<meta data-controller="bridge--session" data-bridge--session-user-value="u1"/>',
      );
    }
  });
});

describe("the notice after sending", () => {
  beforeEach(() => {
    state.user = ada;
  });

  it("comes with the inline form's streams", async () => {
    const streams = await (await post({ body: "hi" }, { Accept: TURBO_STREAM })).text();
    expect(streams).toContain(
      '<turbo-stream action="update" target="notices"><template><div role="status" class="alert alert-success" data-controller="bridge--notice" data-bridge-message="Message sent."',
    );
  });

  it("is left in a cookie by the form on its own page, for the page it redirects to", async () => {
    const browsers: Array<Record<string, string>> = [{}, { "User-Agent": NATIVE }];
    for (const headers of browsers) {
      const response = await post({ body: "hi", standalone: "1" }, headers);
      expect(response.headers.get("Set-Cookie")).toMatch(
        /^notice=Message%20sent\.; Max-Age=60; Path=\/; HttpOnly/,
      );
    }
  });

  it("shows once, on the next page, and not to a prefetch", async () => {
    const cookie = { Cookie: "notice=Message%20sent." };
    const prefetched = await app.request("/", {
      headers: { ...cookie, "X-Sec-Purpose": "prefetch" },
    });
    expect(await prefetched.text()).not.toContain("bridge--notice");
    expect(prefetched.headers.get("Set-Cookie") ?? "").not.toContain("notice=");
    const response = await app.request("/", { headers: cookie });
    expect(await response.text()).toContain('data-bridge-message="Message sent."');
    expect(response.headers.get("Set-Cookie")).toMatch(/^notice=; Max-Age=0; Path=\//);
    expect(await page("/")).not.toContain('data-bridge-message="Message sent."');
  });
});

describe("the appearance", () => {
  it("follows the device until one is chosen, here and in the apps", async () => {
    const html = await (await app.request("/about")).text();
    expect(html).toContain('<html lang="en">');
    expect(html).toContain(
      '<meta data-controller="bridge--theme" data-bridge--theme-theme-value=""/>',
    );
    expect(html).toContain("Following the device.");
    expect(html).toMatch(
      /value="" class="btn btn-sm join-item btn-active" aria-pressed="true">System/,
    );
  });

  it("keeps the one chosen in a cookie and goes back to the About page", async () => {
    const response = await form("/theme", { theme: "dark" });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/about");
    expect(response.headers.get("Set-Cookie")).toMatch(
      /^theme=dark; Max-Age=34560000; Path=\/; HttpOnly/,
    );
    const html = await (await app.request("/about", { headers: { Cookie: "theme=dark" } })).text();
    expect(html).toContain('<html lang="en" data-theme="dark">');
    expect(html).toContain('data-bridge--theme-theme-value="dark"');
    expect(html).toContain("Dark, chosen here.");
  });

  it("goes back to the device's for anything but light or dark, and ignores a cookie it did not set", async () => {
    const response = await form("/theme", { theme: "" });
    expect(response.headers.get("Set-Cookie")).toMatch(/^theme=; Max-Age=0; Path=\//);
    const html = await (await app.request("/", { headers: { Cookie: "theme=neon" } })).text();
    expect(html).toContain('<html lang="en">');
  });
});

describe("the files that tie the domain to the phone apps", () => {
  it("lists the iOS app, with its team, for passkeys", async () => {
    const response = await app.request("/.well-known/apple-app-site-association");
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(await response.json()).toEqual({
      webcredentials: { apps: ["TEAM123456.dev.hotwireskills.example"] },
    });
  });

  it("lists the Android app with its signing certificate, when there is one", async () => {
    const none = await app.request("/.well-known/assetlinks.json");
    expect(await none.json()).toEqual(assetLinks([]));
    state.env.ANDROID_SHA256_FINGERPRINT = "AB:CD";
    const set = await app.request("/.well-known/assetlinks.json");
    expect(await set.json()).toEqual(assetLinks(["AB:CD"]));
  });
});
