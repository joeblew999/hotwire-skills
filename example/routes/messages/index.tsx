import { defineHandler } from "void";
import { Edge } from "../../src/components/edge.tsx";
import { Layout, Notice } from "../../src/components/layout.tsx";
import { MessageForm, MessageItem, NewMessage } from "../../src/components/messages.tsx";
import { createMessage } from "../../src/messages.ts";
import { leaveNotice } from "../../src/notice.ts";
import { signedIn } from "../../src/sign-in.ts";
import {
  acceptsStream,
  broadcast,
  refreshOrRedirect,
  Stream,
  streamResponse,
} from "../../src/turbo.tsx";

const sent = "Message sent.";

// POST /messages: both forms send here, from a signed-in person (anyone reads the messages; no one writes one
// without an account). The one among the messages is answered with streams, which change the page in place; the one
// on its own page (`standalone`) with a redirect.
export const POST = defineHandler(async (c) => {
  const user = signedIn(c);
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

  const message = await createMessage(body, user);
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
