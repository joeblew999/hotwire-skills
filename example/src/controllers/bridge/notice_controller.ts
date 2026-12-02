import { ToastBridgeController } from "@joemasilotti/bridge-components";

// A notice from the server ("Message sent."): in a browser the page shows it, in a daisyUI toast; in the phone apps
// the library's "toast" component shows it natively, as soon as the page has it, and app.css hides the HTML one.
// <div data-controller="bridge--notice" data-bridge-message="Message sent.">Message sent.</div>
export default class extends ToastBridgeController {
  connect() {
    super.connect();
    this.show(new Event("connect"));
  }
}
