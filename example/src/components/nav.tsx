import type { Child } from "hono/jsx";

// The app's top-level pages, in one list. A browser shows them in the navbar on a wide screen and in daisyUI's dock
// (a bottom bar) on a phone; the phone apps show them as native tabs instead (native/ios/App/SceneDelegate.swift,
// native/android/…/MainActivity.kt), with neither bar. Links are plain links: Turbo Drive follows them.
const pages: Array<{
  title: string;
  href: string;
  matches: (path: string) => boolean;
  icon: Child;
}> = [
  {
    title: "Messages",
    href: "/",
    matches: (path) => path === "/" || path.startsWith("/messages"),
    icon: (
      <path d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 0 1-.825-.242m9.345-8.334a2.126 2.126 0 0 0-.476-.095 48.64 48.64 0 0 0-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0 0 11.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155" />
    ),
  },
  {
    title: "About",
    href: "/about",
    matches: (path) => path === "/about",
    icon: (
      <path d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
    ),
  },
  {
    title: "Account",
    href: "/account",
    matches: (path) => path === "/account" || path === "/login" || path.startsWith("/account/"),
    icon: (
      <path d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
    ),
  },
];

// The page the request is for is marked, by the server: `menu-active` and `dock-active` show it, and
// aria-current="page" says it. (Not data-turbo-permanent: Turbo would keep the first page's bar, and its mark.)
const current = (path: string, page: (typeof pages)[number]) =>
  page.matches(path) ? ("page" as const) : undefined;

export function Navbar(props: { path: string }) {
  return (
    <nav class="navbar bg-base-100 shadow-sm">
      <div class="navbar-start">
        <a href="/" class="btn btn-ghost text-xl">
          Hotwire on Void
        </a>
      </div>
      <div class="navbar-end hidden sm:flex">
        <ul class="menu menu-horizontal">
          {pages.map((page) => (
            <li>
              <a
                href={page.href}
                class={current(props.path, page) && "menu-active"}
                aria-current={current(props.path, page)}
              >
                {page.title}
              </a>
            </li>
          ))}
          {/* The guide (routes/guide/) is no tab of the phone apps, so it is not in `pages`: a wide screen has
              its link here, and every screen has one on the About page. */}
          <li>
            <a
              href="/guide"
              class={props.path.startsWith("/guide") ? "menu-active" : undefined}
              aria-current={props.path.startsWith("/guide") ? "page" : undefined}
            >
              Guide
            </a>
          </li>
        </ul>
      </div>
    </nav>
  );
}

export function Dock(props: { path: string }) {
  return (
    <nav class="dock sm:hidden">
      {pages.map((page) => (
        <a
          href={page.href}
          class={current(props.path, page) && "dock-active"}
          aria-current={current(props.path, page)}
        >
          {/* Heroicons (MIT): https://heroicons.com */}
          <svg
            class="size-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke-width="1.5"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            {page.icon}
          </svg>
          <span class="dock-label">{page.title}</span>
        </a>
      ))}
    </nav>
  );
}
