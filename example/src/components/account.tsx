export type PasskeyInfo = {
  id: string;
  name?: string | null;
  deviceType: string;
  backedUp: boolean;
  createdAt?: Date | null;
};

export type AccountUser = {
  id: string;
  email: string;
  name: string;
  /** Whether a code sent to the address has proven it is theirs: not so for an account made with a passkey. */
  emailVerified: boolean;
};

export function AuthPanel(props: {
  step: "email" | "otp";
  email?: string;
  error?: string;
  notice?: string;
  redirectTo: string;
  resetHref: string;
  standalone?: boolean;
}) {
  const { step, email = "", error, notice, redirectTo, resetHref, standalone = false } = props;
  const emailId = standalone ? "Login email" : "Email";
  const codeId = standalone ? "Login code" : "Code";

  return (
    <section id="auth_panel" class="card bg-base-100 shadow-sm">
      <div class="card-body space-y-4">
        <div class="space-y-1">
          <h1 class="card-title">Sign in</h1>
          <p class="text-base-content/70 text-sm">
            Use a passkey for one-tap sign-in, or enter your email for a 6-digit code. New here?
            Enter your email, and sign up with a passkey or a code.
          </p>
        </div>

        {step === "email" ? (
          // One passkey controller for the panel: "Sign in with Passkey" asks the device for a passkey it has, and
          // "Sign up with Passkey" makes an account for the address in the form's field, with a new passkey.
          <div
            class="space-y-4"
            data-controller="bridge--passkey"
            data-bridge--passkey-mode-value="authenticate"
            data-bridge--passkey-redirect-url-value={redirectTo}
            data-bridge--passkey-autofill-value="true"
            data-bridge--passkey-hidden-class="hidden"
          >
            <button
              type="button"
              class="btn btn-outline w-full"
              data-action="click->bridge--passkey#authenticate"
              data-bridge--passkey-target="submit"
            >
              Sign in with Passkey
            </button>

            <div class="divider text-xs text-base-content/60">or with your email</div>

            <form action="/account/otp/send" method="post" class="space-y-3">
              <input type="hidden" name="redirect" value={redirectTo} />
              <input type="hidden" name="reset_href" value={resetHref} />
              {standalone ? <input type="hidden" name="standalone" value="1" /> : null}
              <input
                id={emailId}
                name="email"
                type="email"
                value={email}
                required
                autocomplete="username webauthn"
                placeholder="you@example.com"
                aria-label={emailId}
                class={`input w-full ${error ? "input-error" : ""}`}
                data-bridge--passkey-target="email"
              />
              {error ? (
                <p class="text-error text-sm" data-turbo-temporary="true">
                  {error}
                </p>
              ) : null}
              <button
                type="submit"
                class="btn btn-primary w-full"
                data-turbo-submits-with="Sending…"
              >
                Send code
              </button>
              <button
                type="button"
                class="btn btn-ghost w-full"
                data-action="click->bridge--passkey#signUp"
                data-bridge--passkey-target="submit"
              >
                Sign up with Passkey
              </button>
            </form>
            <div
              role="alert"
              class="alert alert-error hidden text-sm"
              data-bridge--passkey-target="status"
              data-turbo-temporary="true"
            ></div>
          </div>
        ) : (
          <>
            {notice ? (
              <div role="status" class="alert alert-info text-sm" data-turbo-temporary="true">
                {notice}
              </div>
            ) : null}
            <p class="text-sm">
              Enter the 6-digit code sent to <strong>{email}</strong>.
            </p>
            <form action="/account/otp/verify" method="post" class="space-y-3">
              <input type="hidden" name="email" value={email} />
              <input type="hidden" name="redirect" value={redirectTo} />
              <input type="hidden" name="reset_href" value={resetHref} />
              {standalone ? <input type="hidden" name="standalone" value="1" /> : null}
              <input
                id={codeId}
                name="otp"
                type="text"
                inputmode="numeric"
                pattern="[0-9]{6}"
                maxlength={6}
                autocomplete="one-time-code"
                placeholder="123456"
                aria-label={codeId}
                autofocus
                required
                data-controller="otp-input"
                data-action="input->otp-input#input"
                class={`input w-full text-center tracking-widest ${error ? "input-error" : ""}`}
              />
              {error ? (
                <p class="text-error text-sm" data-turbo-temporary="true">
                  {error}
                </p>
              ) : null}
              <button
                type="submit"
                class="btn btn-primary w-full"
                data-turbo-submits-with="Verifying…"
              >
                Verify code
              </button>
            </form>
            <div class="flex items-center justify-between pt-1">
              <form action="/account/otp/send" method="post">
                <input type="hidden" name="email" value={email} />
                <input type="hidden" name="redirect" value={redirectTo} />
                <input type="hidden" name="reset_href" value={resetHref} />
                {standalone ? <input type="hidden" name="standalone" value="1" /> : null}
                <button
                  type="submit"
                  class="btn btn-ghost btn-sm"
                  data-turbo-submits-with="Sending…"
                >
                  Resend code
                </button>
              </form>
              <a href={resetHref} class="link text-sm">
                Use another email
              </a>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export function PasskeyRow({ passkey }: { passkey: PasskeyInfo }) {
  return (
    <li id={`passkey_${passkey.id}`} class="list-row">
      <turbo-frame
        id={`passkey_${passkey.id}_frame`}
        class="col-span-full flex w-full items-center justify-between gap-2"
      >
        <div class="min-w-0">
          <div class="truncate font-medium">{passkey.name || "Passkey"}</div>
          <div class="text-base-content/60 text-xs">
            {passkey.deviceType === "multiDevice" ? "Synced passkey" : "Device passkey"}
            {passkey.backedUp ? " · Backed up" : ""}
          </div>
        </div>
        <div class="flex shrink-0 items-center gap-1">
          <a href={`/account/passkeys/${passkey.id}/edit`} class="btn btn-ghost btn-xs">
            Rename
          </a>
          <form
            action={`/account/passkeys/${passkey.id}/delete`}
            method="post"
            data-turbo-confirm="Remove this passkey?"
          >
            <button
              type="submit"
              class="btn btn-ghost btn-xs text-error"
              data-turbo-submits-with="Removing…"
            >
              Remove
            </button>
          </form>
        </div>
      </turbo-frame>
    </li>
  );
}

export function PasskeyRenameForm({ passkey, error }: { passkey: PasskeyInfo; error?: string }) {
  return (
    <turbo-frame id={`passkey_${passkey.id}_frame`} class="col-span-full w-full">
      <form action={`/account/passkeys/${passkey.id}`} method="post" class="w-full space-y-2">
        <div class="join w-full">
          <input
            id="Passkey name"
            name="name"
            value={passkey.name ?? ""}
            aria-label="Passkey name"
            placeholder="Passkey name"
            autofocus
            required
            class={`input input-sm join-item w-full ${error ? "input-error" : ""}`}
          />
          <button
            type="submit"
            class="btn btn-primary btn-sm join-item"
            data-turbo-submits-with="Saving…"
          >
            Save
          </button>
          <a
            href="/account/passkeys"
            class="btn btn-ghost btn-sm join-item"
            data-turbo-frame="passkeys"
          >
            Cancel
          </a>
        </div>
        {error ? (
          <p class="text-error text-xs" data-turbo-temporary="true">
            {error}
          </p>
        ) : null}
      </form>
    </turbo-frame>
  );
}

export function PasskeyList({ passkeys }: { passkeys: Array<PasskeyInfo> }) {
  return (
    <turbo-frame id="passkeys">
      {passkeys.length === 0 ? (
        <p id="passkeys_empty" class="text-base-content/60 text-sm">
          No passkeys yet. Add one on this device for one-tap sign-in.
        </p>
      ) : (
        <ul id="passkeys_list" class="list">
          {passkeys.map((passkey) => (
            <PasskeyRow passkey={passkey} />
          ))}
        </ul>
      )}
    </turbo-frame>
  );
}

/** What an account made with a passkey shows until its address is confirmed: the button that emails a code, then
 * the code's form (routes/account/confirm/). */
export function ConfirmPanel(props: {
  step: "ask" | "code";
  email: string;
  error?: string;
  notice?: string;
}) {
  const { step, email, error, notice } = props;
  return (
    <section id="confirm_panel" class="card bg-base-100 shadow-sm">
      <div class="card-body space-y-3">
        <div class="space-y-1">
          <h2 class="card-title text-lg">Confirm your address</h2>
          <p class="text-base-content/70 text-sm">
            This account was made with a passkey, so nothing shows yet that <strong>{email}</strong>{" "}
            is yours. Until it does, a sign-in code sent there takes the account, and removes its
            passkeys.
          </p>
        </div>
        {notice ? (
          <div role="status" class="alert alert-info text-sm" data-turbo-temporary="true">
            {notice}
          </div>
        ) : null}
        {step === "ask" ? (
          <form action="/account/confirm/send" method="post" class="space-y-2">
            {error ? (
              <p class="text-error text-sm" data-turbo-temporary="true">
                {error}
              </p>
            ) : null}
            <button type="submit" class="btn btn-primary btn-sm" data-turbo-submits-with="Sending…">
              Confirm address
            </button>
          </form>
        ) : (
          <form action="/account/confirm/verify" method="post" class="space-y-3">
            <input
              // One word: Maestro finds a field in a browser by its id, which XPath splits at a space.
              id="Confirmation"
              name="otp"
              type="text"
              inputmode="numeric"
              pattern="[0-9]{6}"
              maxlength={6}
              autocomplete="one-time-code"
              placeholder="123456"
              aria-label="Confirmation"
              autofocus
              required
              data-controller="otp-input"
              data-action="input->otp-input#input"
              class={`input w-full text-center tracking-widest ${error ? "input-error" : ""}`}
            />
            {error ? (
              <p class="text-error text-sm" data-turbo-temporary="true">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              class="btn btn-primary w-full"
              data-turbo-submits-with="Confirming…"
            >
              Confirm code
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

/** "Delete account", at the foot of the account page. Its link asks first, in this frame (GET /account/delete), and
 * the form there does it (POST /account/delete). The question is the page's own, so it is the same in a browser and
 * in the phone apps, and the form leaves the frame: its answer is the signed-out account page. */
export function DeleteAccount(props: { step: "ask" | "confirm"; error?: string }) {
  return (
    <turbo-frame id="delete_account">
      <section class="card bg-base-100 shadow-sm">
        <div class="card-body space-y-3">
          <div class="space-y-1">
            <h2 class="card-title text-lg">Delete account</h2>
            <p class="text-base-content/70 text-sm">
              Your account, its passkeys and its sessions go. Messages you sent stay, without your
              name.
            </p>
          </div>
          {props.error ? (
            <div role="alert" class="alert alert-error text-sm">
              {props.error}
            </div>
          ) : null}
          {props.step === "ask" ? (
            <a href="/account/delete" class="btn btn-outline btn-error btn-sm self-start">
              Delete this account
            </a>
          ) : (
            <div class="flex flex-wrap items-center gap-2">
              <form action="/account/delete" method="post" data-turbo-frame="_top">
                <button
                  type="submit"
                  class="btn btn-error btn-sm"
                  data-turbo-submits-with="Deleting…"
                >
                  Yes, delete my account
                </button>
              </form>
              <a href="/account" class="btn btn-ghost btn-sm">
                Keep it
              </a>
            </div>
          )}
        </div>
      </section>
    </turbo-frame>
  );
}

export function AccountSignedIn(props: {
  user: AccountUser;
  passkeys: Array<PasskeyInfo>;
  /** The confirm panel as a form's answer shows it; without one, it asks. */
  confirm?: Omit<Parameters<typeof ConfirmPanel>[0], "email">;
  /** "Delete account" as its question or a refusal shows it; without one, its link. */
  deleting?: Parameters<typeof DeleteAccount>[0];
}) {
  const { user, passkeys, confirm = { step: "ask" }, deleting = { step: "ask" } } = props;
  return (
    <>
      {/* Private user topic: passkeys added, renamed, or removed on one device update every other open session. */}
      <turbo-live-stream-source topic={`user:${user.id}`}></turbo-live-stream-source>

      <section id="account_summary" class="card bg-base-100 shadow-sm">
        <div class="card-body flex-row items-center justify-between gap-3">
          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-2">
              <h1 class="card-title">Account</h1>
              {user.emailVerified ? (
                <span class="badge badge-success badge-sm">Verified</span>
              ) : (
                <span class="badge badge-warning badge-sm">Not confirmed</span>
              )}
            </div>
            <p class="truncate text-sm text-base-content/70">
              Signed in as <strong>{user.email}</strong>
            </p>
          </div>
          {/* In the phone apps, a native menu in the top bar (bridge component "menu"), whose "Sign out" asks first
              in a native alert (bridge component "alert"). */}
          <form action="/account/sign-out" method="post" data-controller="bridge--menu">
            <button
              type="submit"
              class="btn btn-outline btn-sm"
              data-turbo-submits-with="Signing out…"
              data-bridge--menu-target="item"
              data-bridge-title="Sign out"
              data-bridge-ios-image="rectangle.portrait.and.arrow.right"
              data-bridge-android-image="logout"
              data-bridge-destructive="true"
              data-controller="bridge--alert"
              data-action="bridge--alert#show"
              data-bridge-description="You will need an email code or a passkey to sign in again."
              data-bridge-confirm="Sign out"
              data-bridge-dismiss="Cancel"
            >
              Sign out
            </button>
          </form>
        </div>
      </section>

      {user.emailVerified ? null : <ConfirmPanel {...confirm} email={user.email} />}

      <section id="passkey_card" class="card bg-base-100 shadow-sm">
        <div class="card-body space-y-3">
          <div class="space-y-1">
            <h2 class="card-title text-lg">Passkeys</h2>
            <p class="text-base-content/70 text-sm">
              Synced live across your browser and phone sessions.
            </p>
          </div>

          <div
            class="space-y-2"
            data-controller="bridge--passkey"
            data-bridge--passkey-mode-value="register"
            data-bridge--passkey-redirect-url-value="/account"
            data-bridge--passkey-hidden-class="hidden"
          >
            <div class="join w-full">
              <input
                id="Passkey label"
                aria-label="Passkey label"
                placeholder="Passkey name (optional)"
                class="input join-item w-full"
                data-bridge--passkey-target="label"
              />
              <button
                type="button"
                class="btn btn-primary join-item"
                data-action="click->bridge--passkey#register"
                data-bridge--passkey-target="submit"
              >
                Add passkey
              </button>
            </div>
            <div
              role="alert"
              class="alert alert-error hidden text-sm"
              data-bridge--passkey-target="status"
              data-turbo-temporary="true"
            ></div>
          </div>

          <PasskeyList passkeys={passkeys} />
        </div>
      </section>

      <DeleteAccount {...deleting} />
    </>
  );
}
