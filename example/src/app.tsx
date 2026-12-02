import { Hono } from "hono";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { RenderAssetTags } from "void";
import { getAuth, getSession, getUser, requireAuth } from "void/auth";
import type { AuthInstance, AuthSession, AuthUser } from "void/auth";
import { countMessages, createMessage, listMessages } from "./messages.ts";
import { chosenTheme, themes } from "./theme.ts";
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
import { Edge } from "./views/edge.tsx";
import { Layout, Notice } from "./views/layout.tsx";
import { MessageForm, MessageItem } from "./views/messages.tsx";
import { About, Home, NewMessage, NotFound, Stats } from "./views/pages.tsx";

// `tags` are the browser bundle's <link> and <script> tags, which main.ssr.tsx passes in.
export type Env = {
  Bindings: {
    tags: RenderAssetTags;
    __voidAuth?: AuthInstance;
    user?: AuthUser | null;
    session?: AuthSession | null;
  };
  Variables: {
    __voidAuth?: AuthInstance;
    user: AuthUser | null;
    session: AuthSession | null;
  };
};

export const app = new Hono<Env>();

app.use("*", async (c, next) => {
  if (c.env.__voidAuth) {
    c.set("__voidAuth", c.env.__voidAuth);
  }
  c.set("user", c.env.user ?? getUser() ?? null);
  c.set("session", c.env.session ?? getSession()?.session ?? null);
  await next();
});

// A cookie the browser sends back over the scheme it came by: https in dev and deployed.
const cookieOptions = (c: Context<Env>) =>
  ({
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Lax",
    path: "/",
  }) as const;

// A notice for the next page, after a form that redirects (a flash): the page that shows it takes it, once. A Turbo
// prefetch of that page doesn't: the visit it may stand in for shows it, or the next one.
function leaveNotice(c: Context<Env>, text: string) {
  setCookie(c, "notice", text, { ...cookieOptions(c), maxAge: 60 });
}
function takeNotice(c: Context<Env>): string | null {
  const notice = getCookie(c, "notice");
  if (!notice || c.req.header("X-Sec-Purpose")?.includes("prefetch")) {
    return null;
  }
  deleteCookie(c, "notice", { path: "/" });
  return notice;
}

const sent = "Message sent.";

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

app.get("/", async (c) => {
  const user = c.get("user");
  return c.html(
    <Layout c={c} title="Messages" notice={takeNotice(c)}>
      <Home messages={await listMessages()} userEmail={user?.email ?? null} />
    </Layout>,
  );
});

app.get("/messages/new", (c) =>
  c.html(
    <Layout c={c} title="New message">
      <NewMessage />
    </Layout>,
  ),
);

app.post("/messages", async (c) => {
  const form = await c.req.formData();
  const body = String(form.get("body") ?? "").trim();
  const standalone = form.has("standalone");
  const inline = acceptsStream(c) && !standalone;

  if (!body) {
    const error = "Write something first.";
    if (inline) {
      return streamResponse(
        c,
        <Stream action="replace" target="message_form">
          <MessageForm error={error} />
        </Stream>,
        422,
      );
    }
    // Turbo renders a 422 answer to a form as the page, errors and all.
    return c.html(
      <Layout c={c} title="New message">
        <NewMessage error={error} />
      </Layout>,
      422,
    );
  }

  const message = await createMessage(body, c.get("user"));
  const prepend = (
    <Stream action="prepend" target="messages">
      <MessageItem message={message} />
    </Stream>
  );
  // Every page following "messages" puts it first. Turbo skips an element whose id is already there,
  // so the page that sent it does not show it twice.
  await broadcast("messages", prepend);

  if (inline) {
    return streamResponse(
      c,
      <>
        {prepend}
        <Stream action="replace" target="message_form">
          <MessageForm />
        </Stream>
        <Stream action="replace" target="edge">
          <Edge c={c} />
        </Stream>
        <Stream action="update" target="notices">
          <Notice text={sent} />
        </Stream>
      </>,
    );
  }
  leaveNotice(c, sent);
  return refreshOrRedirect(c, "/");
});

// A frame's own page: answered with just the frame when the frame asked, a whole page otherwise.
app.get("/stats", async (c) => {
  const stats = <Stats count={await countMessages()} />;
  if (frameRequest(c) === "stats") {
    return c.html(stats);
  }
  return c.html(
    <Layout c={c} title="Stats">
      {stats}
    </Layout>,
  );
});

app.get("/about", (c) =>
  c.html(
    <Layout c={c} title="About">
      <About theme={chosenTheme(c)} />
    </Layout>,
  ),
);

// The About page's appearance: light, dark, or anything else for the device's. Back to the page, which has it now.
app.post("/theme", async (c) => {
  const form = await c.req.formData();
  const theme = themes.find((name) => name === form.get("theme"));
  if (theme) {
    setCookie(c, "theme", theme, { ...cookieOptions(c), maxAge: 60 * 60 * 24 * 400 });
  } else {
    deleteCookie(c, "theme", { path: "/" });
  }
  return c.redirect("/about", 303);
});

app.get("/login", (c) => {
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

app.get("/account", async (c) => {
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

app.post("/account/otp/send", async (c) => {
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

app.post("/account/otp/verify", async (c) => {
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

app.post("/account/sign-out", async (c) => {
  await getAuth(c).api.signOut({ headers: c.req.raw.headers });
  return c.redirect("/account", 303);
});

app.get("/account/passkeys", async (c) => {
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

app.get("/account/passkeys/:id/edit", async (c) => {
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

app.post("/account/passkeys/:id", async (c) => {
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

app.post("/account/passkeys/:id/delete", async (c) => {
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

// Hotwire Native's historical locations. The phone apps act on a redirect to one of these and never
// show it; a browser never gets the redirect (refreshOrRedirect in turbo.tsx). The answer is HTML, and not
// empty, because Turbo follows a form's redirect only to an HTML page (turbo-rails answers the same).
const historicalLocations = {
  recede: "Going back…",
  refresh: "Refreshing…",
  resume: "Staying put…",
};
for (const [action, text] of Object.entries(historicalLocations)) {
  app.get(`/${action}_historical_location`, (c) => c.html(text));
}

app.notFound((c) =>
  c.html(
    <Layout c={c} title="Not found">
      <NotFound />
    </Layout>,
    404,
  ),
);
