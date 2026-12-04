import { BridgeComponent } from "@hotwired/hotwire-native-bridge";
import { visit } from "@hotwired/turbo";
import { authClient } from "../../auth-client.ts";

// Handles Passkey sign-in, sign-up and registration:
// - In a browser, uses Better Auth's WebAuthn client (plus Conditional UI autofill on email inputs).
// - In Hotwire Native iOS/Android (when the native "passkey" component is registered), fetches WebAuthn
//   options inside the WebView so cookies stay unified, delegates the biometric prompt over the bridge,
//   verifies the assertion/attestation back in the WebView, and completes with a Turbo visit.
// Signing up is registration without a session: the address in the panel's email field goes with the request
// (Better Auth's `context`), and the server makes the account once the passkey is checked, and signs it in (auth.ts).
export default class extends BridgeComponent<HTMLElement> {
  static targets = ["label", "status", "submit", "email"];
  static values = {
    mode: { type: String, default: "authenticate" },
    redirectUrl: { type: String, default: "/account" },
    autofill: { type: Boolean, default: false },
  };
  static classes = ["hidden"];
  static component = "passkey";

  // A bridge component loads only in an app that has its native half (BridgeComponent.shouldLoad): in a browser
  // this one would never start, and its buttons would do nothing. It has a browser half too, so it always loads,
  // and `enabled` says which half runs.
  static get shouldLoad() {
    return true;
  }

  declare readonly hasLabelTarget: boolean;
  declare readonly labelTarget: HTMLInputElement;
  declare readonly hasStatusTarget: boolean;
  declare readonly statusTarget: HTMLElement;
  declare readonly submitTargets: Array<HTMLButtonElement>;
  declare readonly hasEmailTarget: boolean;
  declare readonly emailTarget: HTMLInputElement;
  declare readonly modeValue: string;
  declare readonly redirectUrlValue: string;
  declare readonly autofillValue: boolean;
  declare readonly hasHiddenClass: boolean;
  declare readonly hiddenClass: string;

  #disconnected = false;
  #busy = false;

  connect() {
    super.connect();
    this.#disconnected = false;
    this.setBusy(false);
    this.clearStatus();
    if (this.autofillValue && !this.enabled && this.modeValue === "authenticate") {
      void this.startConditionalAutofill();
    }
  }

  disconnect() {
    super.disconnect();
    this.#disconnected = true;
    this.setBusy(false);
  }

  async authenticate(event: Event) {
    event.preventDefault();
    if (this.#busy) {
      return;
    }
    this.setBusy(true);
    this.clearStatus();
    try {
      if (this.enabled) {
        await this.nativeAuthenticate();
        return;
      }
      const { error } = await authClient.signIn.passkey();
      if (this.#disconnected) {
        return;
      }
      if (error) {
        this.showStatus(error.message ?? "Passkey sign-in was cancelled or failed.");
        return;
      }
      this.finish();
    } catch (error) {
      if (!this.#disconnected) {
        this.showStatus(error instanceof Error ? error.message : "Passkey sign-in failed.");
      }
    } finally {
      if (!this.#disconnected) {
        this.setBusy(false);
      }
    }
  }

  async register(event: Event) {
    event.preventDefault();
    if (this.#busy) {
      return;
    }
    this.setBusy(true);
    this.clearStatus();
    const name = this.hasLabelTarget ? this.labelTarget.value.trim() : "";
    try {
      if (this.enabled) {
        await this.nativeRegister(name);
        return;
      }
      const { error } = await authClient.passkey.addPasskey(name ? { name } : undefined);
      if (this.#disconnected) {
        return;
      }
      if (error) {
        this.showStatus(error.message ?? "Could not add passkey.");
        return;
      }
      this.finish();
    } catch (error) {
      if (!this.#disconnected) {
        this.showStatus(error instanceof Error ? error.message : "Could not add passkey.");
      }
    } finally {
      if (!this.#disconnected) {
        this.setBusy(false);
      }
    }
  }

  async signUp(event: Event) {
    event.preventDefault();
    // The address the account is for: the email form's own field, which says what is wrong with one.
    if (this.#busy || !this.hasEmailTarget || !this.emailTarget.reportValidity()) {
      return;
    }
    const email = this.emailTarget.value.trim();
    this.setBusy(true);
    this.clearStatus();
    try {
      if (this.enabled) {
        await this.nativeRegister("", email);
        return;
      }
      const { error } = await authClient.passkey.addPasskey({
        context: email,
        createSession: true,
      });
      if (this.#disconnected) {
        return;
      }
      if (error) {
        this.showStatus(error.message ?? "Could not sign up with a passkey.");
        return;
      }
      this.finish();
    } catch (error) {
      if (!this.#disconnected) {
        this.showStatus(
          error instanceof Error ? error.message : "Could not sign up with a passkey.",
        );
      }
    } finally {
      if (!this.#disconnected) {
        this.setBusy(false);
      }
    }
  }

  private async startConditionalAutofill() {
    if (
      typeof PublicKeyCredential === "undefined" ||
      typeof PublicKeyCredential.isConditionalMediationAvailable !== "function"
    ) {
      return;
    }
    try {
      const available = await PublicKeyCredential.isConditionalMediationAvailable();
      if (!available || this.#disconnected) {
        return;
      }
      const { error } = await authClient.signIn.passkey({ autoFill: true });
      if (!this.#disconnected && !error) {
        this.finish();
      }
    } catch {
      // Passive autofill fails silently when aborted by Turbo navigation or unsupported.
    }
  }

  private async nativeAuthenticate() {
    const res = await fetch("/api/auth/passkey/generate-authenticate-options", {
      credentials: "same-origin",
    });
    if (!res.ok) {
      this.showStatus(await readErrorMessage(res, "Could not start passkey sign-in."));
      return;
    }
    const options: { rpId?: string } = await res.json();
    const reply = await this.requestNative("authenticate", {
      optionsJson: JSON.stringify(options),
      rpId: String(options.rpId ?? ""),
    });
    if (this.#disconnected) {
      return;
    }
    if (reply.error) {
      this.showStatus(reply.error);
      return;
    }
    const response: unknown = JSON.parse(reply.credentialJson);
    const verify = await fetch("/api/auth/passkey/verify-authentication", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ response }),
    });
    if (!verify.ok) {
      this.showStatus(await readErrorMessage(verify, "Passkey verification failed."));
      return;
    }
    this.finish();
  }

  /** A new passkey: an account's own, or, with `signUpEmail`, the first of a new account for that address. */
  private async nativeRegister(name: string, signUpEmail?: string) {
    const query = new URLSearchParams();
    if (name) {
      query.set("name", name);
    }
    if (signUpEmail) {
      query.set("context", signUpEmail);
    }
    const res = await fetch(`/api/auth/passkey/generate-register-options?${query.toString()}`, {
      credentials: "same-origin",
    });
    if (!res.ok) {
      this.showStatus(await readErrorMessage(res, "Could not start passkey registration."));
      return;
    }
    const options: { rp?: { id?: string } } = await res.json();
    const reply = await this.requestNative("register", {
      optionsJson: JSON.stringify(options),
      rpId: String(options.rp?.id ?? ""),
    });
    if (this.#disconnected) {
      return;
    }
    if (reply.error) {
      this.showStatus(reply.error);
      return;
    }
    const answer: Registration = { response: JSON.parse(reply.credentialJson) };
    if (name) {
      answer.name = name;
    }
    if (signUpEmail) {
      answer.createSession = true;
    }
    const verify = await fetch("/api/auth/passkey/verify-registration", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(answer),
    });
    if (!verify.ok) {
      this.showStatus(await readErrorMessage(verify, "Could not save passkey."));
      return;
    }
    this.finish();
  }

  private requestNative(
    event: "authenticate" | "register",
    data: { optionsJson: string; rpId: string },
  ): Promise<{ credentialJson: string; error?: string }> {
    return new Promise((resolve) => {
      this.send(event, data, (message) => {
        const error = typeof message.data.error === "string" ? message.data.error : undefined;
        const credentialJson =
          typeof message.data.credentialJson === "string" ? message.data.credentialJson : "";
        resolve({ credentialJson, error });
      });
    });
  }

  private finish() {
    visit(this.redirectUrlValue, { action: "replace" });
  }

  private setBusy(busy: boolean) {
    this.#busy = busy;
    for (const button of this.submitTargets) {
      button.disabled = busy;
    }
  }

  private clearStatus() {
    if (!this.hasStatusTarget) {
      return;
    }
    this.statusTarget.textContent = "";
    if (this.hasHiddenClass) {
      this.statusTarget.classList.add(this.hiddenClass);
    }
  }

  private showStatus(message: string) {
    if (!this.hasStatusTarget) {
      return;
    }
    this.statusTarget.textContent = message;
    if (this.hasHiddenClass) {
      this.statusTarget.classList.remove(this.hiddenClass);
    }
  }
}

/** What Better Auth's /passkey/verify-registration takes: the device's new passkey, a name for it, and whether to
 * sign in the account it is for (a sign-up). */
type Registration = { response: unknown; name?: string; createSession?: boolean };

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body: { message?: string } = await res.json();
    return body.message || fallback;
  } catch {
    return fallback;
  }
}
