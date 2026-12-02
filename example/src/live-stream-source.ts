import { connectStreamSource, disconnectStreamSource } from "@hotwired/turbo";
import { connectLiveStream } from "void/live/client";

// <turbo-live-stream-source topic="messages"> is a Turbo stream source, like turbo-rails'
// <turbo-cable-stream-source>: what the server publishes to the topic is Turbo Stream HTML, which
// this element hands to Turbo as a "message" event. One connection serves every element on the page.
let stream: ReturnType<typeof connectLiveStream> | undefined;
let next = 0;

class TurboLiveStreamSource extends HTMLElement {
  #subscription?: Promise<() => Promise<void>>;

  connectedCallback() {
    const topic = this.getAttribute("topic");
    if (!topic) {
      return;
    }
    connectStreamSource(this);
    stream ??= connectLiveStream("/live", { withCredentials: true, retryDelay: 1000 });
    const subscription = stream.subscribe({
      // An id of its own, so that a page Turbo renders next never loses its subscription to this one's
      // unsubscribe.
      id: `turbo-${++next}`,
      topic,
      onEvent: (event) => {
        this.dispatchEvent(new MessageEvent("message", { data: event.data }));
      },
    });
    this.#subscription = subscription;
    // `connected` once broadcasts reach this element, as on turbo-rails' <turbo-cable-stream-source>.
    void subscription.then(() => {
      if (this.#subscription === subscription) {
        this.setAttribute("connected", "");
      }
    });
  }

  disconnectedCallback() {
    disconnectStreamSource(this);
    this.removeAttribute("connected");
    void this.#subscription?.then((unsubscribe) => unsubscribe());
    this.#subscription = undefined;
  }
}

customElements.define("turbo-live-stream-source", TurboLiveStreamSource);
