import { BridgeComponent } from "@hotwired/hotwire-native-bridge";

// The web half of joemasilotti/bridge-components' "theme" component, whose native halves the apps register: the apps'
// own bars and screens follow the appearance chosen on the About page, as the pages do. The library's web half sends
// "" for the device's setting, which neither app reads, so an app set dark stayed dark; this one sends null, which both
// read as the device's. Stimulus calls themeValueChanged as it connects, and on each change.
// <meta data-controller="bridge--theme" data-bridge--theme-theme-value="dark">
export default class extends BridgeComponent {
  static component = "theme";
  static values = { theme: String };
  declare readonly themeValue: string;

  themeValueChanged() {
    this.send("connect", { theme: this.themeValue || null });
  }
}
