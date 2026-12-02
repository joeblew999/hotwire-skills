import type { Context } from "hono";
import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import type { Env } from "../app.tsx";
import { isNative } from "../turbo.tsx";
import { Edge } from "./edge.tsx";
import { Dock, Navbar } from "./nav.tsx";

// Turbo reloads the whole page when a tracked asset changes, which is what a deploy does.
const tracked = (tags: string) =>
  tags.replaceAll(/<(link|script)\b/g, '<$1 data-turbo-track="reload"');

export function Layout(props: { c: Context<Env>; title: string; children: Child }) {
  const { c, title, children } = props;
  const { tags } = c.env;
  const native = isNative(c);
  return (
    <>
      {raw("<!doctype html>")}
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          {/* viewport-fit=cover lets a phone's browser put the dock above its home indicator. */}
          <meta
            name="viewport"
            content={`width=device-width, initial-scale=1${native ? "" : ", viewport-fit=cover"}`}
          />
          <title>{title}</title>
          <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
          {/* A page refresh (a redirect to the same page, a broadcast refresh) morphs, keeping scroll. */}
          <meta name="turbo-refresh-method" content="morph" />
          <meta name="turbo-refresh-scroll" content="preserve" />
          <meta name="view-transition" content="same-origin" />
          {/* Who the page is for: the live stream opens its connection again when this changes (live-stream-source.ts). */}
          <meta name="live-owner" content={c.get("user") ? `user:${c.get("user")?.id}` : ""} />
          {/* The bundle's tags go in <head>, where Turbo keeps them across visits; module scripts
              wait for the document anyway. */}
          {raw(tracked(tags.css + tags.preloads + tags.body))}
        </head>
        <body class="min-h-screen bg-base-200">
          {/* The phone apps draw their own bars: the top one from the page's <title>, and tabs for the pages the
              navbar and dock link. No theme switch: light or dark follows the device, here and in the apps, whose
              native bars could not follow a switch in the page. */}
          {native ? null : <Navbar path={c.req.path} />}
          {/* Room under the content for the dock, on a phone's browser. */}
          <main
            class={`container mx-auto max-w-2xl space-y-4 p-4 ${native ? "" : "pb-24 sm:pb-4"}`}
          >
            {children}
            <Edge c={c} />
          </main>
          {native ? null : <Dock path={c.req.path} />}
        </body>
      </html>
    </>
  );
}
