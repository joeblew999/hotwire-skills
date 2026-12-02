import type { Context } from "hono";
import type { Child } from "hono/jsx";
import { live } from "./live.ts";

// What Turbo needs from a server, written once.

export const TURBO_STREAM = "text/vnd.turbo-stream.html";

type Action =
  | "append"
  | "prepend"
  | "replace"
  | "update"
  | "remove"
  | "before"
  | "after"
  | "refresh";

// One <turbo-stream>. Its content goes in a <template>; remove and refresh take none.
export function Stream(props: {
  action: Action;
  target?: string;
  targets?: string;
  method?: "morph";
  children?: Child;
}) {
  const { children, ...attributes } = props;
  return (
    <turbo-stream {...attributes}>
      {children === undefined ? null : <template>{children}</template>}
    </turbo-stream>
  );
}

const html = async (node: Child) => String(await node);

// Turbo asks for streams on every form it submits with a method other than GET.
export const acceptsStream = (c: Context) =>
  c.req.header("Accept")?.includes(TURBO_STREAM) ?? false;

// Answer a form with <turbo-stream> elements. A 4xx status is rendered too (a form with its errors).
export async function streamResponse(c: Context, streams: Child, status: 200 | 422 = 200) {
  return c.body(await html(streams), status, { "Content-Type": `${TURBO_STREAM}; charset=utf-8` });
}

// Send <turbo-stream> elements to every page that shows <turbo-live-stream-source topic={topic}>.
export async function broadcast(topic: string, streams: Child) {
  await live.publish(topic, await html(streams), { type: "turbo-stream" });
}

// The id of the frame that asked (a <turbo-frame src> or a link inside one), if a frame asked.
export const frameRequest = (c: Context) => c.req.header("Turbo-Frame");

// The phone apps say "Hotwire Native" in their user agent.
export const isNative = (c: Context) =>
  /(Turbo|Hotwire) Native/.test(c.req.header("User-Agent") ?? "");

// After a form, tell the phone apps to close a modal and reload the screen under it (Hotwire Native
// acts on the redirect itself); send a browser to `url`.
export const refreshOrRedirect = (c: Context, url: string) =>
  c.redirect(isNative(c) ? "/refresh_historical_location" : url, 303);
