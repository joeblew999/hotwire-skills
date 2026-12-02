import { Controller } from "@hotwired/stimulus";

// Keeps a 6-digit OTP field numeric and submits the enclosing Turbo form automatically once all 6 digits arrive
// (typed, pasted, or filled via iOS/Android one-time-code autofill). The keyboard closes first: on a phone it had
// scrolled the page to keep the field above it, and the page that answers (the account, reloaded in the apps, which
// keep the scroll) would open scrolled the same, its top under the bar.
export default class extends Controller<HTMLInputElement> {
  static values = { length: { type: Number, default: 6 } };

  declare readonly lengthValue: number;

  input() {
    const digits = this.element.value.replaceAll(/\D/g, "").slice(0, this.lengthValue);
    if (this.element.value !== digits) {
      this.element.value = digits;
    }
    if (digits.length === this.lengthValue) {
      this.element.blur();
      this.element.form?.requestSubmit();
    }
  }
}
