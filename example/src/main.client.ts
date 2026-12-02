// The browser's whole bundle: Turbo drives navigation, forms, frames and streams; Stimulus adds behavior.
import "@hotwired/turbo";
import "./app.css";
import "./controllers/index.ts";
import "./live-stream-source.ts";
import { renderStreamMessage } from "@hotwired/turbo";

// Development only: the server's code changed (vite.config.ts, hotwireRefresh), so refresh the page as a broadcast
// refresh would, morphing it in place.
if (import.meta.hot) {
  import.meta.hot.on("hotwire:refresh", () => {
    renderStreamMessage('<turbo-stream action="refresh"></turbo-stream>');
  });
}
