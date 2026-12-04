import type { Context } from "hono";
import type { CloudEnv } from "void";
import { getAuth, requireAuth } from "void/auth";
import type { AuthUser } from "void/auth";
import { isNative } from "./turbo.tsx";

// Who may ask a route, and what the email code's two forms share (routes/account/otp/): docs/sign-in.md.

/**
 * The signed-in person, on a page or a form that needs one: the first line of its handler.
 *
 *     const user = signedIn(c);
 *
 * Signed out, Void's `requireAuth` stops the handler there and sends the visitor to sign in (routes/login.tsx). A
 * browser comes back to the page it asked for. The phone apps show signing in as a modal over the page they were
 * on, and reload that page after, so they are given no address to come back to; nor is a form, whose POST is not
 * sent again.
 */
export function signedIn(c: Context<CloudEnv>): AuthUser {
  const { pathname, search } = new URL(c.req.url);
  const back = c.req.method === "GET" && !isNative(c);
  return requireAuth(c, {
    throwRedirect: back ? `/login?redirect=${encodeURIComponent(pathname + search)}` : "/login",
  });
}

// Where the user may be sent next: a path on this site, or the fallback. The path is read as a browser reads it, so
// `//host`, `/\host` or `/<tab>/host`, which a browser takes for another site, are not one.
export function safeRedirect(
  c: Context,
  raw: FormDataEntryValue | null | undefined,
  fallback: string,
): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value.startsWith("/")) {
    return fallback;
  }
  const here = new URL(c.req.url);
  const url = new URL(value, here);
  return url.origin === here.origin ? `${url.pathname}${url.search}${url.hash}` : fallback;
}

/** What both forms carry: who signs in, whether the panel is on the sign-in page of its own, and where to go next. */
export function signInFields(c: Context, form: FormData) {
  const standalone = form.has("standalone");
  return {
    email: String(form.get("email") ?? "")
      .trim()
      .toLowerCase(),
    standalone,
    resetHref: safeRedirect(c, form.get("reset_href"), standalone ? "/login" : "/account"),
    redirectTo: safeRedirect(c, form.get("redirect"), standalone ? "/" : "/account"),
    title: standalone ? "Sign in" : "Account",
  };
}

// Better Auth limits how often a client IP may ask for a code or try one (Void turns this on when deployed), but only
// on its own routes under /api/auth: a call to `auth.api` skips the limit. So the sign-in forms call those routes, with
// the form's headers, and pass on the session cookie a sign-in sets. A refusal throws an error with Better Auth's
// message, as `auth.api` would.
export async function authRoute(c: Context<CloudEnv>, path: string, body: Record<string, string>) {
  const headers = new Headers(c.req.raw.headers);
  headers.set("Content-Type", "application/json");
  headers.delete("Content-Length");
  const response = await getAuth(c).handler(
    new Request(new URL(`/api/auth${path}`, c.req.url), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
  for (const cookie of response.headers.getSetCookie()) {
    c.header("Set-Cookie", cookie, { append: true });
  }
  if (!response.ok) {
    throw new Error(authErrorMessage(await response.json().catch(() => null), ""));
  }
}

export function authErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null) {
    const record = error as { body?: { message?: unknown }; message?: unknown };
    if (typeof record.body?.message === "string" && record.body.message.length > 0) {
      return record.body.message;
    }
    if (typeof record.message === "string" && record.message.length > 0) {
      return record.message;
    }
  }
  return fallback;
}
