import type { Context } from "hono";
import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import type { Env } from "../app.tsx";
import { isNative } from "../turbo.tsx";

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
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{title}</title>
          <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
          {/* A page refresh (a redirect to the same page, a broadcast refresh) morphs, keeping scroll. */}
          <meta name="turbo-refresh-method" content="morph" />
          <meta name="turbo-refresh-scroll" content="preserve" />
          <meta name="view-transition" content="same-origin" />
          {/* The bundle's tags go in <head>, where Turbo keeps them across visits; module scripts
              wait for the document anyway. */}
          {raw(tracked(tags.css + tags.preloads + tags.body))}
        </head>
        <body class="min-h-screen bg-base-200">
          {/* The phone apps draw their own navigation bar from the page's <title>. */}
          {native ? null : (
            <nav class="navbar bg-base-100 shadow-sm">
              <a href="/" class="btn btn-ghost text-xl">
                Hotwire on Void
              </a>
              <div class="ml-auto flex items-center gap-2">
                <a href="/about" class="btn btn-ghost btn-sm">
                  About
                </a>
                {/* data-turbo-permanent keeps the toggle, and so the theme, across Turbo visits. */}
                <label
                  id="theme"
                  data-turbo-permanent
                  class="swap swap-rotate btn btn-ghost btn-sm"
                >
                  <input
                    type="checkbox"
                    value="dark"
                    class="theme-controller"
                    aria-label="Dark theme"
                  />
                  <span class="swap-off">Light</span>
                  <span class="swap-on">Dark</span>
                </label>
              </div>
            </nav>
          )}
          <main class="container mx-auto max-w-2xl space-y-4 p-4">{children}</main>
        </body>
      </html>
    </>
  );
}
