import { BridgeComponent } from "@hotwired/hotwire-native-bridge";

// A link the phone apps show as a native button in the top bar; in a browser it stays a link.
// <a href="/messages/new" data-controller="bridge--button" data-bridge-title="New">New message</a>
// The apps' own "button" component (Swift, Kotlin) receives "connect" and replies when tapped.
export default class extends BridgeComponent<HTMLElement> {
  static component = "button";

  connect() {
    super.connect();
    const title = this.bridgeElement.bridgeAttribute("title");
    this.send("connect", { title }, () => {
      this.element.click();
    });
  }
}
