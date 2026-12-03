import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { cookieOptions } from "./cookies.ts";

// A notice for the next page, after a form that redirects (a flash): the page that shows it takes it, once. A Turbo
// prefetch of that page doesn't: the visit it may stand in for shows it, or the next one.
export function leaveNotice(c: Context, text: string) {
  setCookie(c, "notice", text, { ...cookieOptions(c), maxAge: 60 });
}

export function takeNotice(c: Context): string | null {
  const notice = getCookie(c, "notice");
  if (!notice || c.req.header("X-Sec-Purpose")?.includes("prefetch")) {
    return null;
  }
  deleteCookie(c, "notice", { path: "/" });
  return notice;
}
