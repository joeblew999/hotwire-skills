import { Controller } from "@hotwired/stimulus";

// Shows the messages whose text holds the query, on the page. The query comes from the page's search field in a
// browser, and from the native search bar in the phone apps (the library's "search" component dispatches
// `bridge--search:queried` on window, and app.css hides the web field). A message that arrives live is filtered too.
// <section data-controller="message-filter"
//          data-action="bridge--search:queried@window->message-filter#queried">
export default class extends Controller<HTMLElement> {
  static targets = ["field", "item", "empty"];
  declare readonly fieldTarget: HTMLInputElement;
  declare readonly itemTargets: Array<HTMLElement>;
  declare readonly hasEmptyTarget: boolean;
  declare readonly emptyTarget: HTMLElement;

  query = "";

  input() {
    this.filter(this.fieldTarget.value);
  }

  queried(event: CustomEvent<{ query: string | null }>) {
    this.filter(event.detail.query ?? "");
  }

  itemTargetConnected(item: HTMLElement) {
    this.show(item);
    this.updateEmpty();
  }

  itemTargetDisconnected() {
    this.updateEmpty();
  }

  private filter(query: string) {
    this.query = query.trim().toLowerCase();
    this.itemTargets.forEach((item) => this.show(item));
    this.updateEmpty();
  }

  private show(item: HTMLElement) {
    const text = item.dataset.text ?? item.textContent ?? "";
    item.hidden = this.query !== "" && !text.toLowerCase().includes(this.query);
  }

  private updateEmpty() {
    if (this.hasEmptyTarget) {
      this.emptyTarget.hidden = this.query === "" || this.itemTargets.some((item) => !item.hidden);
    }
  }
}
