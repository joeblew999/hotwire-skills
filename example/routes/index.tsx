import { defineHandler } from "void";
import { getUser } from "void/auth";
import { Layout } from "../src/components/layout.tsx";
import { MessageForm, MessageList } from "../src/components/messages.tsx";
import { listMessages } from "../src/messages.ts";
import type { Message } from "../src/messages.ts";
import { takeNotice } from "../src/notice.ts";

// GET /: the messages, which anyone reads, and for a signed-in person the form that sends one in place
// (routes/messages/index.tsx answers it). Signed out, the way to signing in stands where the form would.
export const GET = defineHandler(async (c) =>
  c.html(
    <Layout c={c} title="Messages" notice={takeNotice(c)}>
      <Home messages={await listMessages()} userEmail={getUser()?.email ?? null} />
    </Layout>,
  ),
);

function Home({ messages, userEmail }: { messages: Array<Message>; userEmail: string | null }) {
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
            {userEmail ? (
              <a
                href="/messages/new"
                class="btn btn-sm"
                data-controller="bridge--button"
                data-bridge-title="New"
              >
                New message
              </a>
            ) : null}
          </div>
          {/* Above the list, which is newest first: a message appears just under the form that sent it. */}
          {userEmail ? (
            <>
              <p class="text-base-content/60 text-xs">
                Posting as <strong>{userEmail}</strong> ·{" "}
                <a href="/account" class="link">
                  Account
                </a>
              </p>
              <MessageForm />
            </>
          ) : (
            // A page of its own in a browser, which comes back here; a modal over this page in the phone apps.
            <a href="/login" class="btn btn-primary btn-block">
              Sign in to write a message
            </a>
          )}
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
