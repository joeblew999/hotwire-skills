import type { Context } from "hono";
import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import type { CloudEnv } from "void";
import { getUser } from "void/auth";
import { BundleTags } from "../bundle.tsx";
import { chosenTheme } from "../theme.ts";
import { isNative } from "../turbo.tsx";
import { Edge } from "./edge.tsx";
import { Dock, Navbar } from "./nav.tsx";

// A notice from the server ("Message sent."), in the page's toast, or from a stream into it. In the phone apps the
// "toast" bridge component shows it natively instead (controllers/bridge/notice_controller.ts). Temporary: a page
// Turbo restores from its cache doesn't show it again.
export function Notice({ text }: { text: string }) {
  return (
    <div
      role="status"
      class="alert alert-success"
      data-controller="bridge--notice"
      data-bridge-message={text}
      data-turbo-temporary="true"
    >
      {text}
    </div>
  );
}

// The document every page is in: a route (routes/) wraps its page in it.
export function Layout(props: {
  c: Context<CloudEnv>;
  title: string;
  notice?: string | null;
  children: Child;
}) {
  const { c, title, notice, children } = props;
  const user = getUser();
  const native = isNative(c);
  const theme = chosenTheme(c);
  return (
    <>
      {raw("<!doctype html>")}
      {/* daisyUI's light or dark theme, as chosen on the About page; without one, the device's. */}
      <html lang="en" data-theme={theme ?? undefined}>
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
          <meta name="live-owner" content={user ? `user:${user.id}` : ""} />
          {/* The phone apps' own bars and screens take the same theme (controllers/bridge/theme_controller.ts). */}
          <meta data-controller="bridge--theme" data-bridge--theme-theme-value={theme ?? ""} />
          {/* Whom the page is for, to the phone apps: they load their other tabs again when it is someone else
              (controllers/bridge/session_controller.ts). */}
          <meta
            data-controller="bridge--session"
            data-bridge--session-user-value={user?.id ?? ""}
          />
          {/* The bundle's tags go in <head>, where Turbo keeps them across visits; module scripts
              wait for the document anyway. */}
          <BundleTags c={c} />
        </head>
        <body class="min-h-screen bg-base-200">
          {/* The phone apps draw their own bars: the top one from the page's <title>, and tabs for the pages the
              navbar and dock link. */}
          {native ? null : <Navbar path={c.req.path} />}
          {/* Room under the content for the dock, on a phone's browser. */}
          <main
            class={`container mx-auto max-w-2xl space-y-4 p-4 ${native ? "" : "pb-24 sm:pb-4"}`}
          >
            {children}
            <Edge c={c} />
          </main>
          {native ? null : <Dock path={c.req.path} />}
          <div id="notices" class="toast toast-top toast-center z-10">
            {notice ? <Notice text={notice} /> : null}
          </div>
        </body>
      </html>
    </>
  );
}
