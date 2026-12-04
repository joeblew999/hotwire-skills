// auth.ts itself, with Better Auth as it is installed: its routes under /api/auth, on Better Auth's adapter that
// keeps the tables in memory, asked as a page and the phone apps ask them. A passkey here is made by this file, as a
// device makes one: a key pair (Web Crypto's, as the Worker has it), and what WebAuthn has a device send. What a page does with the answers is the
// Maestro flows' (flows/passkey-sign-up.yaml); src/routes.test.tsx has the app's own routes, with Better Auth faked.
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { testUtils } from "better-auth/plugins";
import { beforeEach, describe, expect, test, vi } from "vite-plus/test";

const state = vi.hoisted(() => ({
  /** The newest code sent to each address. */
  codes: new Map<string, string>(),
  published: [] as Array<string>,
  /** The accounts whose messages lost their author (src/messages.ts). */
  forgotten: [] as Array<string>,
}));

vi.mock("void/auth", () => ({ defineAuth: (config: unknown) => config }));
vi.mock("void/live", () => ({
  defineLiveStream: () => ({
    publish: async (topic: string) => {
      state.published.push(topic);
    },
  }),
}));
vi.mock("./email.ts", () => ({
  sendCode: async (email: string, otp: string) => {
    state.codes.set(email, otp);
  },
}));
vi.mock("./messages.ts", () => ({
  forgetAuthor: async (id: string) => {
    state.forgotten.push(id);
  },
}));

const origin = "https://hotwire.localhost:5173";
const host = "hotwire.localhost";

/** The rows these tests read, of the tables Better Auth keeps. */
type Tables = {
  user: Array<{ id: string; email: string }>;
  session: Array<{ createdAt: Date }>;
  account: Array<object>;
  verification: Array<object>;
  passkey: Array<{ userId: string; name?: string }>;
};

/** The app's Better Auth, on tables of its own, and Better Auth's test helpers (its testUtils plugin), which make a
 * user and a session with no sign-in. They are this instance's only, never auth.ts's: whoever reaches them is
 * anyone they like. */
async function start() {
  const tables: Tables = { user: [], session: [], account: [], verification: [], passkey: [] };
  const { default: config } = await import("../auth.ts");
  const options = config({
    defaults: {
      baseURL: origin,
      secret: "a-secret-for-the-tests-of-auth-ts-only",
      trustedOrigins: [origin],
      database: memoryAdapter(tables),
    },
    env: {},
    dialect: "sqlite",
    request: new Request(`${origin}/account`),
  });
  const auth = betterAuth({
    ...options,
    plugins: [...options.plugins, testUtils()],
  });
  const { test: helpers } = await auth.$context;
  return { auth, tables, helpers };
}

/** What these tests read of an answer of Better Auth's. */
type Answer = {
  status: number;
  /** Its message, when it refuses. */
  message: string;
  /** The challenge of a passkey's options. */
  challenge: string;
  /** Who the session is (/get-session), if anyone. */
  user: { email: string; emailVerified: boolean } | null;
};

function read(status: number, body: unknown): Answer {
  const answer: Answer = { status, message: "", challenge: "", user: null };
  if (typeof body !== "object" || body === null) {
    return answer;
  }
  if ("message" in body && typeof body.message === "string") {
    answer.message = body.message;
  }
  if ("challenge" in body && typeof body.challenge === "string") {
    answer.challenge = body.challenge;
  }
  if ("user" in body && typeof body.user === "object" && body.user !== null) {
    const { user } = body;
    if (
      "email" in user &&
      typeof user.email === "string" &&
      "emailVerified" in user &&
      typeof user.emailVerified === "boolean"
    ) {
      answer.user = { email: user.email, emailVerified: user.emailVerified };
    }
  }
  return answer;
}

/** One visitor: a browser's cookies, kept from answer to request. `cookie` is what it starts with (signedIn). */
function visitor(auth: Awaited<ReturnType<typeof start>>["auth"], cookie = "") {
  const cookies = new Map<string, string>();
  if (cookie) {
    const [name, ...value] = cookie.split("=");
    cookies.set(name, value.join("="));
  }
  return {
    async ask(path: string, body?: Sent): Promise<Answer> {
      const headers = new Headers({ Origin: origin });
      if (cookies.size > 0) {
        headers.set("Cookie", [...cookies].map(([name, value]) => `${name}=${value}`).join("; "));
      }
      if (body !== undefined) {
        headers.set("Content-Type", "application/json");
      }
      const response = await auth.handler(
        new Request(`${origin}/api/auth${path}`, {
          method: body === undefined ? "GET" : "POST",
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
      );
      for (const cookie of response.headers.getSetCookie()) {
        const [pair, ...attributes] = cookie.split(";");
        const [name, ...value] = pair.split("=");
        if (attributes.some((attribute) => /^\s*max-age=0\s*$/i.test(attribute))) {
          cookies.delete(name);
        } else {
          cookies.set(name, value.join("="));
        }
      }
      const data: unknown = await response.json().catch(() => null);
      return read(response.status, data);
    },
  };
}

/** Bytes in a row, as one. */
function bytes(...parts: Array<Uint8Array | Array<number> | string>): Uint8Array<ArrayBuffer> {
  const all = parts.map((part) =>
    typeof part === "string" ? new TextEncoder().encode(part) : Uint8Array.from(part),
  );
  const joined = new Uint8Array(all.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of all) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
}
const base64url = (data: Uint8Array) =>
  btoa(String.fromCharCode(...data))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const fromBase64url = (data: string) =>
  Uint8Array.from(atob(data.replaceAll("-", "+").replaceAll("_", "/")), (char) =>
    char.charCodeAt(0),
  );
const sha256 = async (data: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", data));

/** An ECDSA signature as WebAuthn carries it (ASN.1 DER: two integers), from Web Crypto's (the two side by side). */
function der(signature: Uint8Array): Uint8Array {
  const integer = (part: Uint8Array) => {
    let from = 0;
    while (from < part.length - 1 && part[from] === 0) {
      from++;
    }
    const digits = part.subarray(from);
    const value = digits[0] >= 0x80 ? bytes([0], digits) : digits;
    return bytes([0x02, value.length], value);
  };
  const half = signature.length / 2;
  const both = bytes(integer(signature.subarray(0, half)), integer(signature.subarray(half)));
  return bytes([0x30, both.length], both);
}

/** What a device sends for a passkey: to make it known, or to sign in with it. */
type Credential = {
  id: string;
  rawId: string;
  type: "public-key";
  clientExtensionResults: object;
  authenticatorAttachment?: "platform";
  response: {
    clientDataJSON: string;
    attestationObject?: string;
    transports?: Array<string>;
    authenticatorData?: string;
    signature?: string;
  };
};

/** A device's passkey for one account: its key, and what the device sends to make it known and to sign in with it.
 * The flags say a person was there and was checked (a finger, a face); the origin is where it was asked for. */
async function device(asked = origin) {
  const { privateKey, publicKey } = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const raw = crypto.getRandomValues(new Uint8Array(16));
  const id = base64url(raw);
  const client = (type: string, challenge: string) =>
    bytes(JSON.stringify({ type, challenge, origin: asked, crossOrigin: false }));
  return {
    /** The answer to the options of /passkey/generate-register-options (attestation "none"). */
    async make(challenge: string): Promise<Credential> {
      const jwk = await crypto.subtle.exportKey("jwk", publicKey);
      // The public key as COSE has it: an EC2 key (1: 2), for ES256 (3: -7), on P-256 (-1: 1), x (-2) and y (-3).
      const key = bytes(
        [0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20],
        fromBase64url(jwk.x ?? ""),
        [0x22, 0x58, 0x20],
        fromBase64url(jwk.y ?? ""),
      );
      const data = bytes(
        await sha256(bytes(host)),
        [0x45],
        [0, 0, 0, 0],
        new Uint8Array(16),
        [0, raw.length],
        raw,
        key,
      );
      // CBOR: { "fmt": "none", "attStmt": {}, "authData": <bytes> }.
      const attestation = bytes(
        [0xa3, 0x63],
        "fmt",
        [0x64],
        "none",
        [0x67],
        "attStmt",
        [0xa0, 0x68],
        "authData",
        [0x58, data.length],
        data,
      );
      return {
        id,
        rawId: id,
        type: "public-key",
        authenticatorAttachment: "platform",
        clientExtensionResults: {},
        response: {
          clientDataJSON: base64url(client("webauthn.create", challenge)),
          attestationObject: base64url(attestation),
          transports: ["internal"],
        },
      };
    },
    /** The answer to the options of /passkey/generate-authenticate-options. */
    async use(challenge: string): Promise<Credential> {
      const clientData = client("webauthn.get", challenge);
      const data = bytes(await sha256(bytes(host)), [0x05], [0, 0, 0, 1]);
      const signature = await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        privateKey,
        bytes(data, await sha256(clientData)),
      );
      return {
        id,
        rawId: id,
        type: "public-key",
        clientExtensionResults: {},
        response: {
          clientDataJSON: base64url(clientData),
          authenticatorData: base64url(data),
          signature: base64url(der(new Uint8Array(signature))),
        },
      };
    },
  };
}

/** What these tests send Better Auth's routes. */
type Sent = {
  response?: Credential;
  createSession?: boolean;
  name?: string;
  email?: string;
  type?: "sign-in";
  otp?: string;
};

type Visitor = ReturnType<typeof visitor>;
type Device = Awaited<ReturnType<typeof device>>;

/** "Add passkey", on the account page: the options, and the device's new passkey. */
async function addPasskey(page: Visitor, passkey: Device) {
  const options = await page.ask("/passkey/generate-register-options");
  if (options.status !== 200) {
    return options;
  }
  return page.ask("/passkey/verify-registration", {
    response: await passkey.make(options.challenge),
  });
}

/** "Sign in with Passkey". */
async function signIn(page: Visitor, passkey: Device) {
  const options = await page.ask("/passkey/generate-authenticate-options");
  return page.ask("/passkey/verify-authentication", {
    response: await passkey.use(options.challenge),
  });
}

/** Signs in with a code sent to the address, as the email form does. */
async function signInWithCode(page: Visitor, email: string) {
  await page.ask("/email-otp/send-verification-otp", { email, type: "sign-in" });
  await vi.waitFor(() => expect(state.codes.has(email)).toBe(true));
  return page.ask("/sign-in/email-otp", { email, otp: state.codes.get(email) });
}

/** The page of an account that is signed in already, for a test of what comes after signing in: the test helpers
 * make the account, its address confirmed, and its session, with no code and no email. */
async function signedIn({ auth, helpers }: Awaited<ReturnType<typeof start>>, email: string) {
  const account = await helpers.saveUser(helpers.createUser({ email, name: "" }));
  const headers = await helpers.getAuthHeaders({ userId: account.id });
  return visitor(auth, headers.get("cookie") ?? "");
}

const user = async (page: Visitor) => (await page.ask("/get-session")).user;

beforeEach(() => {
  state.codes.clear();
  state.published.length = 0;
  state.forgotten.length = 0;
});

describe("an account is made by an email code alone", () => {
  test("the code sent to an address makes its account, signed in, the address proven", async () => {
    const { auth, tables } = await start();
    const page = visitor(auth);
    expect(await user(page)).toBeNull();

    expect((await signInWithCode(page, "ada@example.com")).status).toBe(200);
    expect(await user(page)).toMatchObject({ email: "ada@example.com", emailVerified: true });
    expect(tables.user).toHaveLength(1);
  });

  test("a passkey makes none: signed out, no device is asked for one, whatever the request carries", async () => {
    const { auth, tables } = await start();
    const page = visitor(auth);

    for (const path of [
      "/passkey/generate-register-options",
      "/passkey/generate-register-options?context=ada%40example.com",
    ]) {
      expect((await page.ask(path)).status, path).toBe(401);
    }
    const handed = await page.ask("/passkey/verify-registration", {
      response: await (await device()).make("bm8gY2hhbGxlbmdl"),
      createSession: true,
    });
    expect(handed.status).not.toBe(200);
    expect(await user(page)).toBeNull();
    expect(tables.user).toHaveLength(0);
    expect(tables.passkey).toHaveLength(0);
  });
});

describe("a passkey added to an account, signed in", () => {
  test("is the account's own, and its open pages are told", async () => {
    const app = await start();
    const { tables } = app;
    const page = await signedIn(app, "ada@example.com");

    const options = await page.ask("/passkey/generate-register-options?name=Laptop");
    const added = await page.ask("/passkey/verify-registration", {
      response: await (await device()).make(options.challenge),
      name: "Laptop",
    });
    expect(added.status).toBe(200);
    expect(tables.user).toHaveLength(1);
    expect(tables.passkey).toMatchObject([{ userId: tables.user[0].id, name: "Laptop" }]);
    expect(state.published).toEqual([`user:${String(tables.user[0].id)}`]);
  });

  test("then signs in, on a page with no session", async () => {
    const app = await start();
    const passkey = await device();
    expect((await addPasskey(await signedIn(app, "ada@example.com"), passkey)).status).toBe(200);

    const page = visitor(app.auth);
    expect((await signIn(page, passkey)).status).toBe(200);
    expect(await user(page)).toMatchObject({ email: "ada@example.com" });
  });

  test("is taken from the phone apps, where the system says it was asked for at the domain alone", async () => {
    const app = await start();
    const page = await signedIn(app, "ada@example.com");
    expect((await addPasskey(page, await device(`https://${host}`))).status).toBe(200);
  });

  test("is refused when it was asked for somewhere else", async () => {
    const app = await start();
    const page = await signedIn(app, "ada@example.com");
    const added = await addPasskey(page, await device("https://elsewhere.example"));
    expect(added.status).toBe(400);
    expect(app.tables.passkey).toHaveLength(0);
  });

  test("stays through a later sign-in code, which is the way back in when a passkey is lost", async () => {
    const app = await start();
    const { tables } = app;
    const passkey = await device();
    await addPasskey(await signedIn(app, "ada@example.com"), passkey);

    const back = visitor(app.auth);
    expect((await signInWithCode(back, "ada@example.com")).status).toBe(200);
    expect(await user(back)).toMatchObject({ email: "ada@example.com" });
    expect(tables.user).toHaveLength(1);
    expect(tables.passkey).toHaveLength(1);
    expect((await signIn(visitor(app.auth), passkey)).status).toBe(200);
  });

  test("needs a session no older than a day", async () => {
    const app = await start();
    const { tables } = app;
    const page = await signedIn(app, "ada@example.com");
    tables.session[0].createdAt = new Date(Date.now() - 25 * 60 * 60 * 1000);

    const options = await page.ask("/passkey/generate-register-options");
    expect(options.status).toBe(403);
    expect(options.message).toBe("Sign in again to add a passkey.");
    expect(tables.passkey).toHaveLength(0);
  });
});

describe("deleting the account (Better Auth's /delete-user)", () => {
  test("takes the account with its passkeys and sessions, signs the page out, and tells its open pages", async () => {
    const { auth, tables } = await start();
    const page = visitor(auth);
    const passkey = await device();
    await signInWithCode(page, "ada@example.com");
    await addPasskey(page, passkey);
    expect(tables.passkey).toHaveLength(1);
    const { id } = tables.user[0];
    state.published.length = 0;

    const deleted = await page.ask("/delete-user", {});
    expect(deleted.status).toBe(200);
    expect(tables.user).toHaveLength(0);
    expect(tables.passkey).toHaveLength(0);
    expect(tables.session).toHaveLength(0);
    expect(await user(page)).toBeNull();
    expect(state.forgotten).toEqual([id]);
    expect(state.published).toEqual([`user:${id}`]);

    // The device still has its passkey, which signs no one in now; the address is free for a new account.
    const other = visitor(auth);
    expect((await signIn(other, passkey)).status).toBeGreaterThanOrEqual(400);
    expect(await user(other)).toBeNull();
    state.codes.clear();
    expect((await signInWithCode(other, "ada@example.com")).status).toBe(200);
    expect(tables.user).toHaveLength(1);
    expect(tables.user[0].id).not.toBe(id);
    expect(tables.passkey).toHaveLength(0);
  });

  test("needs a session no older than a day", async () => {
    const app = await start();
    const page = await signedIn(app, "ada@example.com");
    app.tables.session[0].createdAt = new Date(Date.now() - 25 * 60 * 60 * 1000);

    const refused = await page.ask("/delete-user", {});
    expect(refused.status).toBe(403);
    expect(refused.message).toBe("Sign in again to delete your account.");
    expect(app.tables.user).toHaveLength(1);
    expect(state.forgotten).toEqual([]);
  });

  test("is no one's to ask, signed out", async () => {
    const { auth, tables } = await start();
    await signedIn({ auth, tables, helpers: (await auth.$context).test }, "ada@example.com");

    expect((await visitor(auth).ask("/delete-user", {})).status).toBe(401);
    expect(tables.user).toHaveLength(1);
  });
});
