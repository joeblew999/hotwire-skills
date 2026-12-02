import type { Message } from "../messages.ts";
import { MessageForm, MessageList } from "./messages.tsx";

export function Home({ messages }: { messages: Array<Message> }) {
  return (
    <>
      {/* What the server broadcasts to "messages" arrives here and Turbo applies it. */}
      <turbo-live-stream-source topic="messages"></turbo-live-stream-source>
      <section class="card bg-base-100 shadow-sm">
        <div class="card-body">
          <div class="flex items-center justify-between">
            <h1 class="card-title">Messages</h1>
            {/* A native top-bar button in the phone apps (bridge component "button"). */}
            <a
              href="/messages/new"
              class="btn btn-sm"
              data-controller="bridge--button"
              data-bridge-title="New"
            >
              New message
            </a>
          </div>
          <MessageList messages={messages} />
          <MessageForm />
        </div>
      </section>
      {/* Loads when it scrolls into view, from /stats, which answers with this frame. */}
      <turbo-frame id="stats" src="/stats" loading="lazy">
        <span class="loading loading-dots"></span>
      </turbo-frame>
    </>
  );
}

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

export function Stats({ count }: { count: number }) {
  return (
    <turbo-frame id="stats">
      <div class="stats w-full bg-base-100 shadow-sm">
        <div class="stat">
          <div class="stat-title">Messages</div>
          <div class="stat-value">{count}</div>
          <div class="stat-desc">
            <a href="/stats" class="link">
              Reload in the frame
            </a>
          </div>
        </div>
      </div>
    </turbo-frame>
  );
}

export function About() {
  return (
    <article class="bg-base-100 rounded-box space-y-3 p-6 shadow-sm">
      <h1 class="text-2xl font-bold">About</h1>
      <p>
        Pages are HTML from the server. Turbo Drive turned the link you followed into a fetch, so
        the theme toggle and the script stayed.
      </p>
      <p>
        <a href="/" class="link">
          Back to the messages
        </a>
      </p>
    </article>
  );
}

export function NotFound() {
  return (
    <div role="alert" class="alert alert-warning">
      That page does not exist.{" "}
      <a href="/" class="link">
        Go to the messages
      </a>
    </div>
  );
}
