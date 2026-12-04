import { BridgeComponent } from "@hotwired/hotwire-native-bridge";
import { visit } from "@hotwired/turbo";
import { authClient } from "../../auth-client.ts";

// Handles Passkey sign-in and registration:
// - In a browser, uses Better Auth's WebAuthn client. Only a tap asks for a passkey: the page starts no request of
//   its own as it loads (the browser's passkey "autofill"). A tap had to cancel that one first, and Safari on an
//   iPhone then never showed its passkey sheet: the button stayed grey, with no error. The request also outlived
//   the page under Turbo, so "Add passkey" on the next page hung the same way.
// - In Hotwire Native iOS/Android (when the native "passkey" component is registered), fetches WebAuthn
//   options inside the WebView so cookies stay unified, delegates the biometric prompt over the bridge,
//   verifies the assertion/attestation back in the WebView, and completes with a Turbo visit.
export default class extends BridgeComponent<HTMLElement> {
  static targets = ["label", "status", "submit"];
  static values = {
    redirectUrl: { type: String, default: "/account" },
  };
  static classes = ["hidden"];
  static component = "passkey";

  // A bridge component loads only in an app that has its native half (BridgeComponent.shouldLoad): in a browser
  // this one would never start, and its buttons would do nothing. It has a browser half too, so it always loads,
  // and `enabled` says which half runs. It is asked at a tap, never as the controller connects: in an app it is
  // false until the app has registered its bridge, which on an app's first page is after the controllers connect.
  static get shouldLoad() {
    return true;
  }

  declare readonly hasLabelTarget: boolean;
  declare readonly labelTarget: HTMLInputElement;
  declare readonly hasStatusTarget: boolean;
  declare readonly statusTarget: HTMLElement;
  declare readonly submitTargets: Array<HTMLButtonElement>;
  declare readonly redirectUrlValue: string;
  declare readonly hasHiddenClass: boolean;
  declare readonly hiddenClass: string;

  #disconnected = false;
  #busy = false;

  connect() {
    super.connect();
    this.#disconnected = false;
    this.setBusy(false);
    this.clearStatus();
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

  private async nativeRegister(name: string) {
    const query = new URLSearchParams();
    if (name) {
      query.set("name", name);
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

/** What Better Auth's /passkey/verify-registration takes: the device's new passkey, and a name for it. */
type Registration = { response: unknown; name?: string };

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body: { message?: string } = await res.json();
    return body.message || fallback;
  } catch {
    return fallback;
  }
}
