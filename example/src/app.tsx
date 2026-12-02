import { Hono } from "hono";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { RenderAssetTags } from "void";
import { getSession, getUser } from "void/auth";
import type { AuthInstance, AuthSession, AuthUser } from "void/auth";
import { account } from "./account.tsx";
import { countMessages, createMessage, listMessages } from "./messages.ts";
import { chosenTheme, themes } from "./theme.ts";
import {
  acceptsStream,
  broadcast,
  frameRequest,
  refreshOrRedirect,
  Stream,
  streamResponse,
} from "./turbo.tsx";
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

// Signing in and the account's pages (account.tsx): take this line, that file and views/account.tsx out for an app
// without sign-in.
app.route("/", account);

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
