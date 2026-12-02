// @hotwired/hotwire-native-bridge ships no types. These are the parts this app uses, as documented at
// https://native.hotwired.dev/reference/bridge-components.
declare module "@hotwired/hotwire-native-bridge" {
  import type { Controller } from "@hotwired/stimulus";

  // A message's data crosses to Swift or Kotlin as JSON.
  export type BridgeData = {
    [key: string]: string | number | boolean | null | BridgeData | Array<BridgeData>;
  };

  export class BridgeElement {
    constructor(element: Element);
    get title(): string;
    get enabled(): boolean;
    get disabled(): boolean;
    bridgeAttribute(name: string): string | null;
    setBridgeAttribute(name: string, value: string): void;
    removeBridgeAttribute(name: string): void;
    attribute(name: string): string | null;
    hasClass(className: string): boolean;
    click(): void;
  }

  export class BridgeComponent<E extends Element = Element> extends Controller<E> {
    static component: string;
    get platformOptingOut(): boolean;
    get enabled(): boolean;
    get bridgeElement(): BridgeElement;
    send(
      event: string,
      data?: BridgeData,
      callback?: (message: { data: BridgeData }) => void,
    ): void;
  }
}
