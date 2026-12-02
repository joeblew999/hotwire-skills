import { Controller } from "@hotwired/stimulus";

// Empties a form after Turbo has submitted it successfully.
// <form data-controller="reset-form" data-action="turbo:submit-end->reset-form#reset">
export default class extends Controller<HTMLFormElement> {
  reset(event: CustomEvent<{ success: boolean }>) {
    if (event.detail.success) {
      this.element.reset();
    }
  }
}
