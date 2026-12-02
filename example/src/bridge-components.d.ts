// @joemasilotti/bridge-components ships its Stimulus controllers as plain JavaScript, without types. These are the
// ones this app registers (src/controllers/index.ts), as its source defines them
// (https://github.com/joemasilotti/bridge-components/tree/main/web/controllers).
declare module "@joemasilotti/bridge-components" {
  import type { BridgeComponent } from "@hotwired/hotwire-native-bridge";

  export class AlertBridgeController extends BridgeComponent {
    show(event: Event): void;
  }
  export class ButtonBridgeController extends BridgeComponent {}
  export class FormBridgeController extends BridgeComponent {
    submitStart(event: Event): void;
    submitEnd(event: Event): void;
  }
  export class HapticBridgeController extends BridgeComponent {
    vibrate(): void;
  }
  export class MenuBridgeController extends BridgeComponent {}
  export class ReviewPromptBridgeController extends BridgeComponent {
    prompt(event: Event): void;
  }
  export class SearchBridgeController extends BridgeComponent {}
  export class ShareBridgeController extends BridgeComponent {
    share(): void;
  }
  export class ToastBridgeController extends BridgeComponent {
    show(event: Event): void;
  }
}
