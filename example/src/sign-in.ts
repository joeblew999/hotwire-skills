import type { Context } from "hono";
import type { CloudEnv } from "void";
import { getAuth } from "void/auth";

// What the email code's two forms share (routes/account/otp/): docs/sign-in.md.

// Where a form may send the user next: a path on this site, or the fallback. The path is read as a browser reads it, so
// `//host`, `/\host` or `/<tab>/host`, which a browser takes for another site, are not one.
function safeRedirect(c: Context, raw: FormDataEntryValue | null, fallback: string): string {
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
