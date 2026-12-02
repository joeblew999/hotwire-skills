import { connectStreamSource, disconnectStreamSource } from "@hotwired/turbo";
import { connectLiveStream } from "void/live/client";

// <turbo-live-stream-source topic="messages"> is a Turbo stream source, like turbo-rails'
// <turbo-cable-stream-source>: what the server publishes to the topic is Turbo Stream HTML, which
// this element hands to Turbo as a "message" event. One connection serves every element on the page.
let stream: ReturnType<typeof connectLiveStream> | undefined;
let streamOwner = "";
let next = 0;
const sources = new Set<TurboLiveStreamSource>();

// The page's one connection. Void ties a connection to whoever opened it, and only they can change what it follows: one
// opened signed out can't follow the signed-in user's own topic, nor the other way round. The layout says who the page
// is for (<meta name="live-owner">, which Turbo replaces on each visit), so when that changes, as on signing in or out,
// the connection is opened again, and the elements still on the page follow their topics on it.
function currentStream(): ReturnType<typeof connectLiveStream> {
  const owner = document.querySelector<HTMLMetaElement>('meta[name="live-owner"]')?.content ?? "";
  if (stream && owner !== streamOwner) {
    stream.close();
    stream = undefined;
  }
  if (!stream) {
    streamOwner = owner;
    stream = connectLiveStream("/live", { withCredentials: true, retryDelay: 1000 });
    for (const source of sources) {
      source.follow();
    }
  }
  return stream;
}

class TurboLiveStreamSource extends HTMLElement {
  #subscription?: Promise<() => Promise<void>>;

  connectedCallback() {
    if (!this.getAttribute("topic")) {
      return;
    }
    connectStreamSource(this);
    this.follow();
    sources.add(this);
  }

  disconnectedCallback() {
    sources.delete(this);
    disconnectStreamSource(this);
    this.removeAttribute("connected");
    void this.#subscription?.then((unsubscribe) => unsubscribe()).catch(() => undefined);
    this.#subscription = undefined;
  }

  follow() {
    const subscription = currentStream().subscribe({
      // An id of its own, so that a page Turbo renders next never loses its subscription to this one's
      // unsubscribe.
      id: `turbo-${++next}`,
      topic: this.getAttribute("topic") ?? "",
      onEvent: (event) => {
        this.dispatchEvent(new MessageEvent("message", { data: event.data }));
      },
    });
    this.#subscription = subscription;
    // `connected` once broadcasts reach this element, as on turbo-rails' <turbo-cable-stream-source>; a topic the
    // server refuses (src/live.ts) leaves it off.
    subscription.then(
      () => {
        if (this.#subscription === subscription) {
          this.setAttribute("connected", "");
        }
      },
      () => this.removeAttribute("connected"),
    );
  }
}

customElements.define("turbo-live-stream-source", TurboLiveStreamSource);
