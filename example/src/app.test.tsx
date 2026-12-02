import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

// What the server owes Turbo and the phone apps, asked of the app's own router. Tests run in Node
// (Void's testing guide): KV and the live stream are replaced by in-memory fakes.

const state = vi.hoisted(() => ({
  values: new Map<string, unknown>(),
  published: [] as Array<{ topic: string; payload: unknown }>,
}));

vi.mock("void/kv", () => ({
  kv: {
    map: (prefix: string) => ({
      get: async (key: string) => state.values.get(`${prefix}:${key}`) ?? null,
      put: async (key: string, value: unknown) => {
        state.values.set(`${prefix}:${key}`, value);
      },
      list: async () => ({
        keys: [...state.values.keys()].flatMap((key) =>
          key.startsWith(`${prefix}:`) ? [{ name: key.slice(prefix.length + 1) }] : [],
        ),
        list_complete: true,
      }),
    }),
  },
}));

vi.mock("void/live", () => ({
  defineLiveStream: () => ({
    publish: async (topic: string, payload: unknown) => {
      state.published.push({ topic, payload });
    },
  }),
}));

const { app } = await import("./app.tsx");

const env = { tags: { css: "<link rel=stylesheet href=/app.css>", preloads: "", body: "" } };
const TURBO_STREAM = "text/vnd.turbo-stream.html";
const NATIVE = "Mozilla/5.0 Hotwire Native iOS; Turbo Native iOS; bridge-components: [button];";

function post(fields: Record<string, string>, headers: Record<string, string> = {}) {
  return app.request(
    "/messages",
    { method: "POST", body: new URLSearchParams(fields), headers },
    env,
  );
}

beforeEach(() => {
  state.values.clear();
  state.published.length = 0;
});

describe("pages", () => {
  it("renders the document with the bundle's tags in <head>, tracked", async () => {
    const response = await app.request("/", {}, env);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('<link data-turbo-track="reload" rel=stylesheet href=/app.css></head>');
    expect(html).toContain('<meta name="turbo-refresh-method" content="morph"/>');
  });

  it("follows the messages topic and lazy-loads the stats frame", async () => {
    const html = await (await app.request("/", {}, env)).text();
    expect(html).toContain('<turbo-live-stream-source topic="messages">');
    expect(html).toContain('<turbo-frame id="stats" src="/stats" loading="lazy">');
  });

  it("leaves out the web navbar in the phone apps", async () => {
    const web = await (await app.request("/", {}, env)).text();
    const native = await (
      await app.request("/", { headers: { "User-Agent": NATIVE } }, env)
    ).text();
    expect(web).toContain("<nav");
    expect(native).not.toContain("<nav");
  });

  it("answers an unknown path with 404 in the layout", async () => {
    const response = await app.request("/nope", {}, env);
    expect(response.status).toBe(404);
    expect(await response.text()).toContain("That page does not exist.");
  });
});

describe("the inline form (Turbo Streams)", () => {
  it("prepends the message, replaces the form, and broadcasts the prepend", async () => {
    const response = await post({ body: "hello" }, { Accept: `${TURBO_STREAM}, text/html` });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain(TURBO_STREAM);
    const streams = await response.text();
    expect(streams).toMatch(
      /^<turbo-stream action="prepend" target="messages"><template><li id="message_/,
    );
    expect(streams).toContain('<turbo-stream action="replace" target="message_form">');

    expect(state.published).toHaveLength(1);
    expect(state.published[0].topic).toBe("messages");
    expect(String(state.published[0].payload)).toContain('<turbo-stream action="prepend"');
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
      const response = await app.request(`/${action}_historical_location`, {}, env);
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toContain("text/html");
      expect(await response.text()).not.toBe("");
    }
  });
});

describe("the stats frame", () => {
  it("answers a frame request with the frame alone", async () => {
    await post({ body: "one" }, { Accept: TURBO_STREAM });
    const response = await app.request("/stats", { headers: { "Turbo-Frame": "stats" } }, env);
    const html = await response.text();
    expect(html).toMatch(/^<turbo-frame id="stats">/);
    expect(html).not.toContain("<html");
    expect(html).toContain('<div class="stat-value">1</div>');
  });

  it("answers a plain visit with the whole page around the frame", async () => {
    const html = await (await app.request("/stats", {}, env)).text();
    expect(html).toContain("<!doctype html>");
    expect(html).toContain('<turbo-frame id="stats">');
  });
});
