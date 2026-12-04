import { BridgeComponent } from "@hotwired/hotwire-native-bridge";

// The web half of the apps' own "session" component (SessionComponent.swift, SessionComponent.kt): each page tells
// the app whom it was made for. A phone app has a page per tab, each loaded when the app started. When a page names
// someone else than the page before it did (someone signed in, or out), the app loads its other tabs again, so none
// keeps the page of the person before. Stimulus calls userValueChanged as it connects, and on each change.
// <meta data-controller="bridge--session" data-bridge--session-user-value="…">
export default class extends BridgeComponent {
  static component = "session";
  static values = { user: String };
  declare readonly userValue: string;

  userValueChanged() {
    this.send("connect", { user: this.userValue });
  }
}
