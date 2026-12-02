import { Hono } from "hono";
import type { RenderAssetTags } from "void";
import { createMessage, listMessages } from "./messages.ts";
import {
  acceptsStream,
  broadcast,
  frameRequest,
  refreshOrRedirect,
  Stream,
  streamResponse,
} from "./turbo.tsx";
import { Layout } from "./views/layout.tsx";
import { MessageForm, MessageItem } from "./views/messages.tsx";
import { About, Home, NewMessage, NotFound, Stats } from "./views/pages.tsx";

// `tags` are the browser bundle's <link> and <script> tags, which main.ssr.tsx passes in.
export type Env = { Bindings: { tags: RenderAssetTags } };

export const app = new Hono<Env>();

app.get("/", async (c) =>
  c.html(
    <Layout c={c} title="Messages">
      <Home messages={await listMessages()} />
    </Layout>,
  ),
);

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

  const message = await createMessage(body);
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
      </>,
    );
  }
  return refreshOrRedirect(c, "/");
});

// A frame's own page: answered with just the frame when the frame asked, a whole page otherwise.
app.get("/stats", async (c) => {
  const stats = <Stats count={(await listMessages()).length} />;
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
      <About />
    </Layout>,
  ),
);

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
