import { chromium } from "playwright";
import type { Browser, Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

// What Turbo, Stimulus and the live stream do in a real browser, against the dev server that
// tests/dev-server.ts starts. Run with `npm run test:browser`.

const url = process.env.APP_URL ?? "";
let browser: Browser;

beforeAll(async () => {
  if (!url) {
    throw new Error("APP_URL is not set: run these tests with `npm run test:browser`");
  }
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

// A page in a browser context of its own (its own cookies), recording console errors.
async function open(path: string) {
  // The dev certificate's CA need not be in this machine's trust store.
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const errors: Array<string> = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  await page.goto(url + path);
  if (path === "/") {
    await following(page);
  }
  return { page, errors, close: () => context.close() };
}

// Waits until the page's <turbo-live-stream-source> receives broadcasts.
const following = (page: Page) =>
  page.locator("turbo-live-stream-source[connected]").waitFor({ state: "attached" });

// Follows a link with Turbo and waits for the visit to finish (turbo:load), past any cached preview.
async function visit(page: Page, selector: string) {
  const loaded = page.evaluate(
    () =>
      new Promise((resolve) => {
        document.addEventListener("turbo:load", resolve, { once: true });
      }),
  );
  await page.click(selector);
  await loaded;
}

// Lets Turbo finish rendering: it renders a stream on the animation frame after announcing it.
const repainted = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }),
  );

// A mark on window survives a Turbo visit and is gone after a full reload.
const mark = (page: Page) => page.evaluate(() => Object.assign(window, { hotwireMark: true }));
const marked = (page: Page) => page.evaluate(() => "hotwireMark" in window);

async function send(page: Page, text: string) {
  await page.fill("#message_form input[name=body]", text);
  await page.click("#message_form button[type=submit]");
}

// Counts, on <html data-prepends>, the prepend streams Turbo renders for `text`: from a form answer or a
// broadcast alike.
function watchPrepends(page: Page, text: string) {
  return page.evaluate((text) => {
    document.addEventListener("turbo:before-stream-render", (event) => {
      const stream = event.target;
      if (
        // oxlint-disable-next-line @nkzw/no-instanceof -- narrowing a DOM event's target in the browser
        stream instanceof Element &&
        stream.getAttribute("action") === "prepend" &&
        stream.innerHTML.includes(text)
      ) {
        const html = document.documentElement;
        html.dataset.prepends = String(Number(html.dataset.prepends ?? "0") + 1);
      }
    });
  }, text);
}

const prependsRendered = (page: Page, count: number) =>
  page.waitForFunction(
    (count) => Number(document.documentElement.dataset.prepends ?? "0") >= count,
    count,
  );

const unique = (label: string) =>
  `${label} ${Date.now()} ${Math.random().toString(36).slice(2, 6)}`;

describe("Turbo Drive", () => {
  it("follows a link without reloading the page", async () => {
    const { page, errors, close } = await open("/");
    await mark(page);
    await page.click('nav a[href="/about"]');
    await page.waitForURL(`${url}/about`);
    await expect(page.locator("h1").textContent()).resolves.toBe("About");
    expect(await marked(page)).toBe(true);
    expect(errors).toEqual([]);
    await close();
  });

  it("keeps the theme toggle across visits (data-turbo-permanent)", async () => {
    const { page, errors, close } = await open("/");
    await page.click("label#theme");
    await page.click('nav a[href="/about"]');
    await page.waitForURL(`${url}/about`);
    expect(await page.isChecked(".theme-controller")).toBe(true);
    expect(errors).toEqual([]);
    await close();
  });
});

describe("the inline form", () => {
  it("adds the message in place and empties itself", async () => {
    const { page, errors, close } = await open("/");
    await mark(page);
    const text = unique("in place");
    await send(page, text);
    await page.locator("#messages li", { hasText: text }).waitFor();
    expect(await page.inputValue("#message_form input[name=body]")).toBe("");
    expect(page.url()).toBe(`${url}/`);
    expect(await marked(page)).toBe(true);
    expect(errors).toEqual([]);
    await close();
  });

  it("shows the error for an empty message", async () => {
    const { page, close } = await open("/");
    await send(page, "");
    await expect(page.locator("#message_form .text-error").textContent()).resolves.toBe(
      "Write something first.",
    );
    // The 422 answer is the only error the browser logs.
    await close();
  });
});

describe("live updates", () => {
  it("reach another open page once, also after it followed links", async () => {
    const sender = await open("/");
    const viewer = await open("/");

    const first = unique("broadcast");
    await watchPrepends(sender.page, first);
    await send(sender.page, first);
    await viewer.page.locator("#messages li", { hasText: first }).waitFor();
    expect(await viewer.page.locator("#messages li", { hasText: first }).count()).toBe(1);
    // The sender gets the prepend twice, in its form answer and from the broadcast, in either order,
    // and shows the message once.
    await prependsRendered(sender.page, 2);
    await repainted(sender.page);
    expect(await sender.page.locator("#messages li", { hasText: first }).count()).toBe(1);

    await visit(viewer.page, 'nav a[href="/about"]');
    await visit(viewer.page, 'nav a[href="/"]');
    await following(viewer.page);

    const second = unique("after navigation");
    await send(sender.page, second);
    await viewer.page.locator("#messages li", { hasText: second }).waitFor();
    expect(await viewer.page.locator("#messages li", { hasText: second }).count()).toBe(1);

    expect(sender.errors).toEqual([]);
    expect(viewer.errors).toEqual([]);
    await sender.close();
    await viewer.close();
  });
});

describe("the stats frame", () => {
  it("loads from /stats once it scrolls into view", async () => {
    const { page, errors, close } = await open("/");
    // loading="lazy": the frame loads only when it is visible.
    await page.locator("#stats").scrollIntoViewIfNeeded();
    const value = page.locator("#stats .stat-value");
    await value.waitFor();
    expect(Number.isInteger(Number(await value.textContent()))).toBe(true);
    expect(errors).toEqual([]);
    await close();
  });
});

describe("the form on its own page", () => {
  it("redirects to the messages, which show the new one", async () => {
    const { page, errors, close } = await open("/messages/new");
    const text = unique("standalone");
    await send(page, text);
    await page.waitForURL(`${url}/`);
    await page.locator("#messages li", { hasText: text }).waitFor();
    expect(errors).toEqual([]);
    await close();
  });
});
