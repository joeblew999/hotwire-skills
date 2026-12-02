import type { Message } from "../messages.ts";

// Each part a stream or a frame replaces has an id; the server renders it the same way every time.

export function MessageItem({ message }: { message: Message }) {
  return (
    <li id={`message_${message.id}`} class="list-row">
      <span>{message.body}</span>
      <div class="flex items-center gap-2">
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
export function MessageForm(props: { standalone?: boolean; body?: string; error?: string }) {
  const { standalone = false, body = "", error } = props;
  return (
    <form
      id="message_form"
      action="/messages"
      method="post"
      class="space-y-2"
      data-controller="reset-form"
      data-action="turbo:submit-end->reset-form#reset"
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
        <button type="submit" class="btn btn-primary join-item">
          Send
        </button>
      </div>
      {error ? <p class="text-error text-sm">{error}</p> : null}
    </form>
  );
}
