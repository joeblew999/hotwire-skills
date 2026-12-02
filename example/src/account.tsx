// Signing in: the sign-in page, the account page, the email code's two forms and the passkeys (docs/sign-in.md).
// A router of its own, which app.tsx mounts.
import { Hono } from "hono";
import type { Context } from "hono";
import { getAuth, requireAuth } from "void/auth";
import type { Env } from "./app.tsx";
import {
  acceptsStream,
  broadcast,
  frameRequest,
  isNative,
  refreshOrRedirect,
  Stream,
  streamResponse,
} from "./turbo.tsx";
import {
  AccountSignedIn,
  AuthPanel,
  PasskeyList,
  PasskeyRenameForm,
  PasskeyRow,
} from "./views/account.tsx";
import { Layout } from "./views/layout.tsx";
import { NotFound } from "./views/pages.tsx";

export const account = new Hono<Env>();

// Where a form may send the user next: a path on this site, or the fallback. The path is read as a browser reads it, so
// `//host`, `/\host` or `/<tab>/host`, which a browser takes for another site, are not one.
function safeRedirect(c: Context<Env>, raw: FormDataEntryValue | null, fallback: string): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value.startsWith("/")) {
    return fallback;
  }
  const here = new URL(c.req.url);
  const url = new URL(value, here);
  return url.origin === here.origin ? `${url.pathname}${url.search}${url.hash}` : fallback;
}

// Better Auth limits how often a client IP may ask for a code or try one (Void turns this on when deployed), but only
// on its own routes under /api/auth: a call to `auth.api` skips the limit. So the sign-in forms call those routes, with
// the form's headers, and pass on the session cookie a sign-in sets. A refusal throws an error with Better Auth's
// message, as `auth.api` would.
async function authRoute(c: Context<Env>, path: string, body: Record<string, string>) {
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

function authErrorMessage(error: unknown, fallback: string): string {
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

account.get("/login", (c) => {
  if (c.get("user")) {
    return refreshOrRedirect(c, "/account");
  }
  const redirectTo = isNative(c) ? "/refresh_historical_location" : "/";
  return c.html(
    <Layout c={c} title="Sign in">
      <AuthPanel step="email" redirectTo={redirectTo} resetHref="/login" standalone />
    </Layout>,
  );
});

account.get("/account", async (c) => {
  const user = c.get("user");
  if (!user) {
    return c.html(
      <Layout c={c} title="Account">
        <AuthPanel step="email" redirectTo="/account" resetHref="/account" />
      </Layout>,
    );
  }
  const passkeys = await getAuth(c).api.listPasskeys({ headers: c.req.raw.headers });
  return c.html(
    <Layout c={c} title="Account">
      <AccountSignedIn user={user} passkeys={passkeys} />
    </Layout>,
  );
});

account.post("/account/otp/send", async (c) => {
  const form = await c.req.formData();
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  const standalone = form.has("standalone");
  const resetHref = safeRedirect(c, form.get("reset_href"), standalone ? "/login" : "/account");
  const redirectTo = safeRedirect(c, form.get("redirect"), standalone ? "/" : "/account");
  const title = standalone ? "Sign in" : "Account";

  const renderPanel = (props: Parameters<typeof AuthPanel>[0], status: 200 | 422 = 200) => {
    const panel = <AuthPanel {...props} />;
    if (acceptsStream(c)) {
      return streamResponse(
        c,
        <Stream action="replace" target="auth_panel">
          {panel}
        </Stream>,
        status,
      );
    }
    return c.html(
      <Layout c={c} title={title}>
        {panel}
      </Layout>,
      status,
    );
  };

  if (!email || !email.includes("@")) {
    return renderPanel(
      {
        step: "email",
        email,
        error: "Enter a valid email address.",
        redirectTo,
        resetHref,
        standalone,
      },
      422,
    );
  }

  try {
    await authRoute(c, "/email-otp/send-verification-otp", { email, type: "sign-in" });
  } catch (error) {
    return renderPanel(
      {
        step: "email",
        email,
        error: authErrorMessage(error, "Could not send code."),
        redirectTo,
        resetHref,
        standalone,
      },
      422,
    );
  }

  return renderPanel({
    step: "otp",
    email,
    notice: "A 6-digit code is on its way.",
    redirectTo,
    resetHref,
    standalone,
  });
});

account.post("/account/otp/verify", async (c) => {
  const form = await c.req.formData();
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  const otp = String(form.get("otp") ?? "").replaceAll(/\D/g, "");
  const standalone = form.has("standalone");
  const resetHref = safeRedirect(c, form.get("reset_href"), standalone ? "/login" : "/account");
  const redirectTo = safeRedirect(c, form.get("redirect"), standalone ? "/" : "/account");
  const title = standalone ? "Sign in" : "Account";

  const renderError = (error: string) => {
    const panel = (
      <AuthPanel
        step="otp"
        email={email}
        error={error}
        redirectTo={redirectTo}
        resetHref={resetHref}
        standalone={standalone}
      />
    );
    if (acceptsStream(c)) {
      return streamResponse(
        c,
        <Stream action="replace" target="auth_panel">
          {panel}
        </Stream>,
        422,
      );
    }
    return c.html(
      <Layout c={c} title={title}>
        {panel}
      </Layout>,
      422,
    );
  };

  if (!email || otp.length !== 6) {
    return renderError("Enter the 6-digit code.");
  }

  try {
    await authRoute(c, "/sign-in/email-otp", { email, otp });
  } catch (error) {
    return renderError(authErrorMessage(error, "That code is invalid or expired."));
  }

  return refreshOrRedirect(c, redirectTo);
});

account.post("/account/sign-out", async (c) => {
  await getAuth(c).api.signOut({ headers: c.req.raw.headers });
  return c.redirect("/account", 303);
});

account.get("/account/passkeys", async (c) => {
  const user = requireAuth(c, { throwRedirect: "/account" });
  const passkeys = await getAuth(c).api.listPasskeys({ headers: c.req.raw.headers });
  const list = <PasskeyList passkeys={passkeys} />;
  if (frameRequest(c) === "passkeys") {
    return c.html(list);
  }
  return c.html(
    <Layout c={c} title="Account">
      <AccountSignedIn user={user} passkeys={passkeys} />
    </Layout>,
  );
});

account.get("/account/passkeys/:id/edit", async (c) => {
  const user = requireAuth(c, { throwRedirect: "/account" });
  const id = c.req.param("id");
  const passkeys = await getAuth(c).api.listPasskeys({ headers: c.req.raw.headers });
  const passkey = passkeys.find((item) => item.id === id);
  if (!passkey) {
    return c.html(
      <Layout c={c} title="Not found">
        <NotFound />
      </Layout>,
      404,
    );
  }
  if (frameRequest(c) === `passkey_${passkey.id}_frame`) {
    return c.html(<PasskeyRenameForm passkey={passkey} />);
  }
  return c.html(
    <Layout c={c} title="Rename passkey">
      <AccountSignedIn user={user} passkeys={passkeys} />
    </Layout>,
  );
});

// Better Auth refuses to change a passkey that is gone, as one removed meanwhile on another device is. Such a change
// answers as a removal would: null here. Any other refusal stands.
async function goneOrThrow(c: Context<Env>, id: string, error: unknown): Promise<null> {
  const passkeys = await getAuth(c).api.listPasskeys({ headers: c.req.raw.headers });
  if (passkeys.some((item) => item.id === id)) {
    throw error;
  }
  return null;
}

// What the user's pages show once a passkey is gone: its row removed, or, after the last one, the empty list.
async function passkeyRemoved(c: Context<Env>, id: string) {
  const passkeys = await getAuth(c).api.listPasskeys({ headers: c.req.raw.headers });
  return passkeys.length === 0 ? (
    <Stream action="replace" target="passkeys">
      <PasskeyList passkeys={[]} />
    </Stream>
  ) : (
    <Stream action="remove" target={`passkey_${id}`} />
  );
}

account.post("/account/passkeys/:id", async (c) => {
  const user = requireAuth(c, { throwRedirect: "/account" });
  const id = c.req.param("id");
  const form = await c.req.formData();
  const name = String(form.get("name") ?? "").trim();

  if (!name) {
    const passkeys = await getAuth(c).api.listPasskeys({ headers: c.req.raw.headers });
    const current = passkeys.find((item) => item.id === id);
    if (!current) {
      return c.redirect("/account", 303);
    }
    const rename = <PasskeyRenameForm passkey={current} error="Write a name first." />;
    if (acceptsStream(c)) {
      return streamResponse(
        c,
        <Stream action="replace" target={`passkey_${id}_frame`}>
          {rename}
        </Stream>,
        422,
      );
    }
    return c.html(
      <Layout c={c} title="Account">
        <AccountSignedIn user={user} passkeys={passkeys} />
      </Layout>,
      422,
    );
  }

  const passkey = await getAuth(c)
    .api.updatePasskey({ body: { id, name }, headers: c.req.raw.headers })
    .then(
      (result) => result.passkey,
      (error: unknown) => goneOrThrow(c, id, error),
    );
  const stream = passkey ? (
    <Stream action="replace" target={`passkey_${id}`}>
      <PasskeyRow passkey={passkey} />
    </Stream>
  ) : (
    await passkeyRemoved(c, id)
  );
  await broadcast(`user:${user.id}`, stream);

  if (acceptsStream(c)) {
    return streamResponse(c, stream);
  }
  return c.redirect("/account", 303);
});

account.post("/account/passkeys/:id/delete", async (c) => {
  const user = requireAuth(c, { throwRedirect: "/account" });
  const id = c.req.param("id");
  await getAuth(c)
    .api.deletePasskey({ body: { id }, headers: c.req.raw.headers })
    .catch((error: unknown) => goneOrThrow(c, id, error));
  const stream = await passkeyRemoved(c, id);
  await broadcast(`user:${user.id}`, stream);

  if (acceptsStream(c)) {
    return streamResponse(c, stream);
  }
  return c.redirect("/account", 303);
});
