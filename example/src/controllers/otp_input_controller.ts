import { Controller } from "@hotwired/stimulus";

// Keeps a 6-digit OTP field numeric and submits the enclosing Turbo form automatically once all 6 digits arrive
// (typed, pasted, or filled via iOS/Android one-time-code autofill).
export default class extends Controller<HTMLInputElement> {
  static values = { length: { type: Number, default: 6 } };

  declare readonly lengthValue: number;

  input() {
    const digits = this.element.value.replaceAll(/\D/g, "").slice(0, this.lengthValue);
    if (this.element.value !== digits) {
      this.element.value = digits;
    }
    if (digits.length === this.lengthValue) {
      // The page that answers, the account signed in, opens from its top. Both ways it comes keep the scroll the page
      // has now: the apps reload the same address, and a browser's Turbo refreshes it (turbo-refresh-scroll). On a
      // phone the keyboard had scrolled the page to keep this field in view, and closing it doesn't scroll it back.
      this.element.blur();
      window.scrollTo(0, 0);
      this.element.form?.requestSubmit();
    }
  }
}
