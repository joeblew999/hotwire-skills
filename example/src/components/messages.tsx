import type { Message } from "../messages.ts";

// Each part a stream or a frame replaces has an id; the server renders it the same way every time.

export function MessageItem({ message }: { message: Message }) {
  return (
    <li
      id={`message_${message.id}`}
      class="list-row"
      data-message-filter-target="item"
      data-text={message.body}
    >
      {/* daisyUI's list row gives its second part what the first leaves, which for a long message is nothing: the
          time then breaks at every letter. So the message takes the row, and who and when wrap under it. */}
      <span class="list-col-grow">{message.body}</span>
      <div class="list-col-wrap flex items-center gap-2">
        {message.author ? <span class="badge badge-ghost badge-xs">{message.author}</span> : null}
        <time class="text-base-content/60 text-xs" datetime={new Date(message.at).toISOString()}>
          {new Date(message.at).toUTCString()}
        </time>
      </div>
    </li>
  );
}

export function MessageList({ messages }: { messages: Array<Message> }) {
  return (
    <ul id="messages" class="list">
      {messages.map((message) => (
        <MessageItem message={message} />
      ))}
    </ul>
  );
}

// `standalone` is the form on its own page (/messages/new, a modal in the phone apps): after it, the
// server redirects instead of answering with streams. Its field has a label of its own: Android's modal sheet
// leaves the page behind, with the inline form, in the accessibility tree.
// In the phone apps, sending taps the phone (bridge component "haptic"), and the form on its own page sends from a
// native button in the top bar (bridge component "form"), greyed out while it sends; app.css hides the web one.
export function MessageForm(props: { standalone?: boolean; body?: string; error?: string }) {
  const { standalone = false, body = "", error } = props;
  const controllers = ["reset-form", "bridge--haptic", ...(standalone ? ["bridge--form"] : [])];
  const actions = [
    "turbo:submit-start->bridge--haptic#vibrate",
    "turbo:submit-end->reset-form#reset",
    ...(standalone
      ? ["turbo:submit-start->bridge--form#submitStart", "turbo:submit-end->bridge--form#submitEnd"]
      : []),
  ];
  return (
    <form
      id="message_form"
      action="/messages"
      method="post"
      class="space-y-2"
      data-controller={controllers.join(" ")}
      data-action={actions.join(" ")}
    >
      {standalone ? <input type="hidden" name="standalone" value="1" /> : null}
      <div class="join w-full">
        <input
          name="body"
          value={body}
          class={`input join-item w-full ${error ? "input-error" : ""}`}
          placeholder="Say something"
          autocomplete="off"
          aria-label={standalone ? "Message text" : "Message"}
        />
        <button type="submit" class="btn btn-primary join-item" data-bridge--form-target="submit">
          Send
        </button>
      </div>
      {error ? <p class="text-error text-sm">{error}</p> : null}
    </form>
  );
}

// The form's own page: GET /messages/new shows it, and POST /messages again, with the error, for an empty message.
export function NewMessage(props: { body?: string; error?: string }) {
  return (
    <section class="card bg-base-100 shadow-sm">
      <div class="card-body">
        <h1 class="card-title">New message</h1>
        <MessageForm standalone body={props.body} error={props.error} />
      </div>
    </section>
  );
}
