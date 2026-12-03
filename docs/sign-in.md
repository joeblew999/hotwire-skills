# Signing in

No passwords: a code by email, or a passkey. Both come from [Better Auth](https://www.better-auth.com), which Void
sets up for you (`void/auth`: its routes under `/api/auth`, its tables in D1, the session cookie), and which
[`auth.ts`](../example/auth.ts) configures. The pages are Turbo forms, like any other ([Forms](forms.md)).

| Part | Where |
|---|---|
| Email codes and passkeys on, passwords off | [`auth.ts`](../example/auth.ts): Better Auth's `emailOTP` and `passkey` plugins |
| Sending the code | [`src/email.ts`](../example/src/email.ts), with Void's email; the sender is `email.from` in `void.config.ts` |
| The forms and the passkey list | [`routes/account/`](../example/routes/account) and [`routes/login.tsx`](../example/routes/login.tsx); what they share is [`src/sign-in.ts`](../example/src/sign-in.ts), [`src/passkeys.tsx`](../example/src/passkeys.tsx) and [`src/components/account.tsx`](../example/src/components/account.tsx) |
| Six digits send the form | [`otp_input_controller.ts`](../example/src/controllers/otp_input_controller.ts) |
| Passkeys, in a browser and in the apps | [`bridge/passkey_controller.ts`](../example/src/controllers/bridge/passkey_controller.ts), with `PasskeyComponent.swift` and `PasskeyComponent.kt` in the apps |
| The auth tables | `db/migrations/`, written by `vp exec void db generate` from `auth.ts` |

## The email code

`/account` signed out shows the email form. `POST /account/otp/send` asks Better Auth to send a code, and answers
with a Turbo Stream that replaces the panel with the code's form. `POST /account/otp/verify` signs in with the code:
a wrong one answers `422` and Better Auth's message ("Invalid OTP", then "Too many attempts" after three), the right
one redirects where the form said. The database keeps a hash of the code, never the code.

Both forms call Better Auth's own routes, `/api/auth/email-otp/send-verification-otp` and `/api/auth/sign-in/email-otp`,
through `getAuth(c).handler` (`authRoute` in `src/sign-in.ts`), and pass on the session cookie the sign-in sets. Deployed,
those routes limit each client IP, to 3 codes and 3 tries a minute (the `emailOTP` plugin's); a call to `getAuth(c).api`
skips the limit, and anyone could have the app send codes to any address without end.

Where the form sends you next is a path on this site only. `safeRedirect` reads it with `new URL` against the
request, as a browser would: `//host`, `/\host` and `/<tab>/host` are all other sites to a browser.

A message's author shows on the public messages page, so it is the user's name, never their email address. Signing in
with a code gives no name, so those messages show no author.

The code field has `autocomplete="one-time-code"`, so the phones offer the code from the email or message they got,
and its Stimulus controller sends the form when the sixth digit arrives. It closes the keyboard and scrolls the page to
its top first. The signed-in account page keeps the scroll the page had: the apps reload the same address, and a
browser's Turbo refreshes it (`turbo-refresh-scroll`). On a phone the keyboard had scrolled the page to keep the field
in view, and closing it doesn't scroll it back, so the account would open with "Signed in as" under the top bar.

Better Auth sends the email in the background, after answering, so the form says the code is on its way even when
sending failed. The server's log says why.

## Void's email

The code goes out through `sendEmail` from `void/email`, in [`src/email.ts`](../example/src/email.ts):

- **On a dev server**, the message lands in Void's inbox instead: the server prints its address when it starts
  (`Email inbox: http://localhost:5173/__void/inbox?token=…`). Open it with `https://`, which the example's dev
  server speaks, to read the code. The sender is `email.from` from `void.config.ts`.
- **Deployed** to your own Cloudflare account, it is sent from that address, which must be on a domain the account
  can send from ([Deploying](deploying.md#email-and-passkeys)).

Void turns email on because a file it scans imports `void/email`: `src/`, `routes/`, `middleware/` and a few others,
but not `auth.ts`, at the root. So the sending lives in `src/email.ts`, and `auth.ts` loads it inside the hook with
`await import(…)`. Imported at the top of `auth.ts` instead, it breaks `vp test`: Void reads `auth.ts` by itself to
write the auth tables' schema, and under the tests `void/email`'s address checker, CommonJS, can't load.

## Passkeys

In a browser, the passkey controller uses Better Auth's WebAuthn client ([`src/auth-client.ts`](../example/src/auth-client.ts)).
The email field's `autocomplete="username webauthn"` lets the browser offer saved passkeys as you click into it.
The dev server's name (`hotwire.localhost`) is a domain to WebAuthn, which an address made of numbers is not, so a
passkey can be tried on a dev server, by hand: add one on the account page, sign out, and sign in with it, with the
Mac's Touch ID or a phone.

In the phone apps the same controller is a bridge component, `passkey`. A bridge component's controller loads only
in an app that has its native half; this one has work to do in a browser too, so it says
`static get shouldLoad() { return true }`, and `this.enabled` tells it which half runs. Its web half fetches the options from Better
Auth in the web view, where the session cookie is; the native half asks the system for the passkey
(AuthenticationServices on iOS, Credential Manager on Android); the web half posts the answer back to Better Auth.

The system gives a passkey only to an app that the page's domain names: the files in
[`routes/.well-known/`](../example/routes/.well-known).

- **iOS**, on a dev server too. The app says which name is its own
  ([`App.entitlements`](../example/native/ios/App/App.entitlements): `webcredentials:<name>`, which `vp run ios`
  sets with the app's address), and iOS asks that name for `/.well-known/apple-app-site-association`, which names
  the app as `<APPLE_TEAM_ID>.<bundle identifier>`. For a name on your Mac the entitlement ends with
  `?mode=developer`: the simulator then asks the Mac itself, not Apple's servers. It asks on port 443, never on the
  port the pages are at, so on a Mac a dev server answers on 443 as well, with that one file (`answerIos` in
  [`vite.config.ts`](../example/vite.config.ts)). A build for the simulator is signed by no one, so `vp run ios`
  builds it under the team the server names: `APPLE_TEAM_ID`, `XXXXXXXXXX` until you set yours. iOS says the passkey
  was asked for at the domain alone (`https://hotwire.localhost`, no port), which [`auth.ts`](../example/auth.ts)
  accepts beside the page's own origin.
- **Android**, on a dev server too. Android keeps no passkeys itself: it asks an app on the device that does, on a
  phone usually Google Password Manager with a Google account. An emulator has none as it comes, and then Android
  offers only "Create passkey on another device?". So the example has a keeper of its own,
  [`native/android/keeper`](../example/native/android/keeper): a second small app in the same Gradle project, which
  `vp run android` builds, installs beside the app and makes the emulator's keeper (the two settings that Android's
  "Passwords, passkeys & accounts" screen writes). Android still asks in its own sheet, and the keeper then makes
  the passkey or signs with it, without a finger: it is for an emulator, never a phone. Android says the passkey
  was asked for by the app's signing certificate (`android:apk-key-hash:…`), which `auth.ts` accepts for the one in
  `ANDROID_SHA256_FINGERPRINT`. A dev server takes this Mac's debug key for it, which signs every debug build
  (`androidDebugKey` in `vite.config.ts`), unless you name one. `/.well-known/assetlinks.json` names the app by the
  same certificate, for Google Password Manager on a real phone; the emulator's keeper does not ask for it.

When the system refuses, the page shows its reason ("iOS gave no passkey (1004): Application with identifier … is
not associated with domain …"; "Android gave no passkey (…): …").

The account's passkeys can be renamed in place (a Turbo Frame) and removed. One that another device removed first is
dropped from the page, as that device's broadcast would have done, instead of failing. Each change is also broadcast
to the user's own live topic, `user:<id>`, which [`src/live.ts`](../example/src/live.ts) lets only that user follow, so
their other open pages and apps update ([Live updates](live-updates.md)).

Void ties a live connection to whoever opened it, and only they can change what it follows. A page keeps its one
connection across Turbo visits, so one opened signed out can't follow `user:<id>` after signing in. The layout says
who each page is for (`<meta name="live-owner">`), and
[`src/live-stream-source.ts`](../example/src/live-stream-source.ts) opens the connection again when that changes.

## Checking it

```sh
vp test                                  # the routes: src/routes.test.tsx, "signing in…" and "the account's passkeys"
vp run flows:web otp-sign-in             # the flow in a browser, against your dev server
vp run flows:web passkey                 # a passkey in a browser, with a fingerprint reader the flow touches
vp run flows:ios passkey                 # a passkey in the iOS app, with the simulator's Face ID
vp run flows:android passkey             # a passkey in the Android app, with the emulator's keeper
curl https://hotwire.localhost/.well-known/apple-app-site-association   # what iOS asks, on port 443
vp run test:all                          # it in a browser and in both apps, on the test server
```

[`flows/otp-sign-in.yaml`](../example/flows/otp-sign-in.yaml) signs in with a wrong code, then the right one, and
signs out: in a browser, and on the Account tab of both apps, where "Sign out" is in a native menu. It reads the
code where you would, in Void's inbox: [`flows/otp.js`](../example/flows/otp.js) gets the inbox with Void's token
(`.void/dev-trigger-token`, which the tasks pass to Maestro), and takes the newest code sent to the address. The
test runs' server is a dev server for this reason ([Testing](testing.md)).

[`flows/passkey.yaml`](../example/flows/passkey.yaml) adds a passkey, signs out and signs in with it: in a browser
and in both apps. A passkey needs a fingerprint or a face, which no flow has. So the command that runs a flow has
a reader for its device ([`tasks/reader.ts`](../example/tasks/reader.ts)), and the flow touches it with a step of
its own ([`flows/touch.js`](../example/flows/touch.js)) after it presses the button.

- **In a browser** the reader is Chrome's own virtual authenticator. The page's request waits for the touch, as it
  would at a real reader, and never reaches your Mac's Touch ID.
- **In the iOS app** iOS asks first in its own sheet ("Save a passkey?", then "Sign In"), which the flow presses,
  and then looks for a face. The reader tells the simulator that it knows a face, and at the touch, that it sees it.
  By hand, that is the Simulator's Features menu: Face ID, Enrolled, then Matching Face.
- **In the Android app** Android asks in its own sheet ("Create passkey to sign in to Hotwire?", then "Use your
  saved passkey for Hotwire", or a list to choose from when the emulator keeps several), which the flow presses.
  The keeper asks for no finger, so the touch does nothing there. A run that stopped at the sheet leaves it up in
  the app's place; the reader closes it before the next flow.

What no flow checks: Google Password Manager on a real phone, with a Google account and a public domain.

## What breaks

| Symptom | Cause |
|---|---|
| "Sign in with Passkey" and "Add passkey" do nothing in a browser, and the console is empty | The controller is a bridge component, which loads only in an app with its native half: one with a browser half overrides `shouldLoad` |
| In the iOS app: "iOS gave no passkey (1004): Application with identifier … is not associated with domain …" | The name did not name the app when iOS asked, which it does as the app is installed. Nothing answered on the Mac's port 443 (no dev server was running, or another program has the port), or the app was built under another team than `APPLE_TEAM_ID`. Start the dev server, then `vp run ios` |
| In the Android app, "Add passkey" opens "Create passkey on another device?" | The emulator has nothing that keeps a passkey: `vp run android` installs the example's keeper and chooses it ("Test passkeys" under Settings, "Passwords, passkeys & accounts") |
| The form says the code is on its way, and none comes | Better Auth sends in the background: read the server's log |
| "neither SEND_EMAIL nor __VOID_PROXY is available", and no inbox printed when the dev server starts | Nothing Void scans imports `void/email`: keep it in `src/` |
| "'from' is required" in the log | No `email.from` in `void.config.ts` |
| `vp test` stops before any test: "exports is not defined", in `email-validator` | `auth.ts` imports `void/email` at its top: load it inside the hook |
| "Too many requests. Please try again later." on the email form, deployed | Better Auth's limit for the client's IP: 3 codes and 3 tries a minute |
| No limit on sending codes, deployed | The route calls `getAuth(c).api`, which skips it: call Better Auth's route (`authRoute`) |
| "Missing Better Auth secret" from `vp preview` | A production build needs `BETTER_AUTH_SECRET` in `.env`; a dev server has Void's own |
| A passkey changed on one device doesn't show on another | The page doesn't follow `user:<id>`, or `src/live.ts` refuses it |
| In the iOS app, signed in, the page opens scrolled, its top under the bar | The reload keeps the scroll the keyboard left: scroll to the top as the code is sent (`otp_input_controller.ts`) |
| "live: connection owner mismatch" in the log, after signing in or out | The page's live connection was opened by someone else: it must be opened again (`live-owner`) |
| In the phone apps, signed in on Account, the Messages tab still says "Sign in with Passkey or Email OTP" | Each tab is a web view with the page it loaded, and nothing tells it that the session changed: it shows it when it loads again. The flow checks the signed-in messages in a browser only |
