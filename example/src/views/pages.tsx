import type { Message } from "../messages.ts";
import type { Theme } from "../theme.ts";
import { MessageForm, MessageList } from "./messages.tsx";

export function Home({
  messages,
  userEmail,
}: {
  messages: Array<Message>;
  userEmail?: string | null;
}) {
  return (
    <>
      {/* What the server broadcasts to "messages" arrives here and Turbo applies it. */}
      <turbo-live-stream-source topic="messages"></turbo-live-stream-source>
      {/* The search filters the list on the page (controllers/message_filter_controller.ts). */}
      <section
        class="card bg-base-100 shadow-sm"
        data-controller="message-filter"
        data-action="bridge--search:queried@window->message-filter#queried"
      >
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
          <p class="text-base-content/60 text-xs">
            {userEmail ? (
              <>
                Posting as <strong>{userEmail}</strong> ·{" "}
                <a href="/account" class="link">
                  Account
                </a>
              </>
            ) : (
              <a href="/login" class="link">
                Sign in with Passkey or Email OTP
              </a>
            )}
          </p>
          {/* Above the list, which is newest first: a message appears just under the form that sent it. */}
          <MessageForm />
          {/* The search field; in the phone apps a native search bar instead (bridge component "search"). */}
          <label class="input input-sm w-full" data-controller="bridge--search">
            <svg
              class="h-4 w-4 opacity-50"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              class="grow"
              placeholder="Search messages"
              aria-label="Search messages"
              autocomplete="off"
              data-message-filter-target="field"
              data-action="input->message-filter#input"
            />
          </label>
          <MessageList messages={messages} />
          <p class="text-base-content/60 text-sm" data-message-filter-target="empty" hidden>
            No messages match.
          </p>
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

const themes = [
  { value: "", label: "System", now: "Following the device." },
  { value: "light", label: "Light", now: "Light, chosen here." },
  { value: "dark", label: "Dark", now: "Dark, chosen here." },
] as const;

export function About({ theme }: { theme: Theme | null }) {
  const now = themes.find((option) => option.value === (theme ?? ""));
  return (
    <>
      <article class="bg-base-100 rounded-box space-y-3 p-6 shadow-sm">
        {/* In the phone apps, a native share button in the top bar for this page (bridge component "share"). */}
        <div data-controller="bridge--share"></div>
        <h1 class="text-2xl font-bold">About</h1>
        <p>
          Pages are HTML from the server. Turbo Drive turned the link you followed into a fetch, so
          the script stayed loaded.
        </p>
        <p>
          <a href="/" class="link">
            Back to the messages
          </a>
        </p>
        {/* Only in the phone apps, which ask the App Store or Google Play (bridge component "review-prompt"). */}
        <button
          type="button"
          class="btn btn-sm"
          data-controller="bridge--review-prompt"
          data-action="bridge--review-prompt#prompt"
        >
          Rate this app
        </button>
      </article>
      {/* The pages' theme, and the phone apps' own (layout.tsx): a cookie, so each page has it from the server. */}
      <section class="card bg-base-100 shadow-sm">
        <div class="card-body">
          <h2 class="card-title text-lg">Appearance</h2>
          <p class="text-base-content/70 text-sm">{now?.now}</p>
          <form action="/theme" method="post" class="join">
            {themes.map((option) => (
              <button
                type="submit"
                name="theme"
                value={option.value}
                class={`btn btn-sm join-item ${option === now ? "btn-active" : ""}`}
                aria-pressed={option === now ? "true" : "false"}
              >
                {option.label}
              </button>
            ))}
          </form>
        </div>
      </section>
    </>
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
