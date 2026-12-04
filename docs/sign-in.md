# Signing in

No passwords: a code by email makes the account and is the way back into it, and a passkey, added once signed in,
signs in with one touch. Both come from [Better Auth](https://www.better-auth.com), which Void
sets up for you (`void/auth`: its routes under `/api/auth`, its tables in D1, the session cookie), and which
[`auth.ts`](../example/auth.ts) configures. The pages are Turbo forms, like any other ([Forms](forms.md)).

| Part | Where |
|---|---|
| Email codes and passkeys on, passwords off | [`auth.ts`](../example/auth.ts): Better Auth's `emailOTP` and `passkey` plugins |
| Sending the code | [`src/email.ts`](../example/src/email.ts), with Void's email; the sender is `email.from` in `void.config.ts` |
| The forms and the passkey list | [`routes/account/`](../example/routes/account) and [`routes/login.tsx`](../example/routes/login.tsx); what they share is [`src/sign-in.ts`](../example/src/sign-in.ts), [`src/passkeys.tsx`](../example/src/passkeys.tsx) and [`src/components/account.tsx`](../example/src/components/account.tsx) |
| Six digits send the form | [`otp_input_controller.ts`](../example/src/controllers/otp_input_controller.ts) |
| A page for a signed-in person | `signedIn(c)` in [`src/sign-in.ts`](../example/src/sign-in.ts), the first line of its route; `/login` brings the visitor back |
| An account is made by a code alone, and a passkey is a signed-in person's | [`auth.ts`](../example/auth.ts): the passkey plugin's `registration`, and `hooks.before` |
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
  can send from ([Deploying](deploying.md#email-from-your-own-domain)).

Void turns email on because a file it scans imports `void/email`: `src/`, `routes/`, `middleware/` and a few others,
but not `auth.ts`, at the root. So the sending lives in `src/email.ts`, and `auth.ts` loads it inside the hook with
`await import(…)`. Imported at the top of `auth.ts` instead, it breaks `vp test`: Void reads `auth.ts` by itself to
write the auth tables' schema, and under the tests `void/email`'s address checker, CommonJS, can't load.

## Passkeys

In a browser, the passkey controller uses Better Auth's WebAuthn client ([`src/auth-client.ts`](../example/src/auth-client.ts)).
Only a tap asks for a passkey: "Sign in with Passkey", or "Add passkey" on the account page. The page starts no
passkey request of its own as it loads (the browser's passkey autofill, `autocomplete="username webauthn"`): see
[what breaks](#what-breaks).
The dev server's name (`hotwire.localhost`) is a domain to WebAuthn, which an address made of numbers is not, so a
passkey can be tried on a dev server, by hand: add one on the account page, sign out, and sign in with it, with the
Mac's Touch ID or a phone.

In the phone apps the same controller is a bridge component, `passkey`. A bridge component's controller loads only
in an app that has its native half; this one has work to do in a browser too, so it says
`static get shouldLoad() { return true }`, and `this.enabled` tells it which half runs. It asks at the tap, never
as it connects: in an app that is false until the app has registered its bridge, which on an app's first page is
after the controllers connect. Its web half fetches the options from Better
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
- **Android**, on a dev server too. Android keeps no passkeys itself: it asks the keepers the device has on, and
  an emulator comes with one, Google Password Manager. That one gives a passkey only to an app the domain names in
  `/.well-known/assetlinks.json`, a file Google must be able to retrieve
  ([Android's prerequisites](https://developer.android.com/identity/credential-manager/prerequisites)), which it
  can't from a name on your Mac. So for a name on your Mac, and only for one, the example has a keeper of its own
  for tests, [`native/android/keeper`](../example/native/android/keeper): a second small app in the same Gradle
  project, which `vp run android` builds, installs, and sends new passkeys to, beside the emulator's own keeper
  (the two settings that Android's "Passwords, passkeys & accounts" screen writes). Android still asks in its own
  sheet; the test keeper then makes the passkey or signs with it, without a finger and without reading
  `assetlinks.json`. Android says the passkey was asked for by the app's signing certificate
  (`android:apk-key-hash:…`), which `auth.ts` accepts for the one in `ANDROID_SHA256_FINGERPRINT`: a wrong one fails
  on a dev server as it would deployed. A dev server takes this Mac's debug key for it, which signs every debug
  build (`androidDebugKey` in `vite.config.ts`), unless you name one. `/.well-known/assetlinks.json` names the app
  by the same certificate.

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

## The code first, then a passkey

An account is made by an email code and by nothing else: the first code sent to an address, typed back, makes its
account and signs it in, with the address proven (`emailVerified`). A passkey is added from the account page, signed
in: the passkey plugin's registration takes a session (`requireSession`, its default), so there is no signing up
with a passkey, and signed out Better Auth answers `401` to a request for one.

That order is what makes the rest hold:

- **The address is proven before anything is tied to it.** A passkey made for an address no one has proven would
  let someone make an account for your address before you do, and keep a key to it.
- **The code is the way back in.** A lost phone, a removed passkey, a new device: sign in with a code, remove the
  old passkey on the account page, add a new one. A later code takes nothing away from the account.
- **A passkey outlives the session that added it**, so that session must be fresh: no older than a day (Better
  Auth's `freshAge`). `hooks.before` in `auth.ts` checks it first, to say what to do ("Sign in again to add a
  passkey.").

So the app needs email that arrives: on a dev server Void's inbox has it, and deployed it is real email, from a
domain of yours ([Deploying](deploying.md#email-from-your-own-domain)).

## A page for a signed-in person

Anyone reads the messages; writing one takes an account. A route that is a signed-in person's says so in its first
line, with `signedIn` from [`src/sign-in.ts`](../example/src/sign-in.ts):

```tsx
// routes/messages/index.tsx
export const POST = defineHandler(async (c) => {
  const user = signedIn(c);
  // …
  const message = await createMessage(body, user);
```

`signedIn` is Void's `requireAuth` with the example's sign-in page: it gives the user, or stops the handler there
and sends the visitor to sign in.

| Signed out, asked by | The answer |
|---|---|
| A browser, for a page | `302` to `/login?redirect=<the page>`; signing in goes to that page. The address is kept only as a path on this site (`safeRedirect`) |
| A phone app | `302` to `/login`, with no address to come back to: the apps show signing in as a modal over the page they are on ("Sign in to write a message" opens it), and signing in closes the modal and loads that page again (`/refresh_historical_location`) |
| A form (`POST`) | `303` to `/login`, and nothing is stored. A form is not sent again after signing in |

The pages say it too: signed out, the messages have "Sign in to write a message" where the form would be, and no
link to the form's page.

No address is left open by forgetting it: [`src/routes.test.tsx`](../example/src/routes.test.tsx) lists the
addresses anyone may ask, and asks every other route file, signed out, for its redirect to `/login`. A new route
fails that test until it calls `signedIn`, or is named in the list.

In a phone app each tab has a page of its own, loaded when the app started. So the apps load their other tabs
again when someone signs in or out: every page names whom it is for, and the app compares it with the page before
([Hotwire Native](hotwire-native.md#tabs)). After signing in on the Account tab, the Messages tab has its form;
after signing out, it offers signing in again.

An app built before that kept the Messages tab it had, which still offered signing in. Its button opens the modal
for someone signed in already, and the server cannot answer that with a redirect: the iOS app's modal then showed
"Error loading page: the page could not be loaded because Turbo is not present". A modal's first page is loaded by
a web view of its own, which follows the redirect by itself to `/refresh_historical_location`, a page without
Turbo. So `/login` answers the apps with a page that says who is signed in, and "Continue", a link to
`/refresh_historical_location`: a visit Turbo asks the app about, which closes the modal and loads the tab again.

## Deleting the account

"Delete this account", at the foot of the account page, asks first, in the page: its link loads the question into
its own frame (`GET /account/delete`), so it is the same in a browser and in both apps, with no dialog of the
system's. "Yes, delete my account" is `POST /account/delete`, which calls Better Auth's `/api/auth/delete-user`
(`user.deleteUser` in [`auth.ts`](../example/auth.ts)): the account and its sessions go, and the page is the
signed-out account page again. The form leaves the frame (`data-turbo-frame="_top"`), as its answer is a whole
page.

- With no password to ask for again, Better Auth takes a session no older than a day; `hooks.before` says what to
  do with an older one ("Sign in again to delete your account.").
- `databaseHooks.user.delete` removes the account's passkeys (D1 does by itself, as that table refers to the user;
  said there, it holds on any database), takes the account's name off its messages, which stay
  (`forgetAuthor`, [`src/messages.ts`](../example/src/messages.ts)), and tells the account's other open pages,
  which are signed out now.
- The device keeps its passkey, which signs no one in any more. The address is free for a new account.

## Checking it

```sh
vp test                                  # the routes (src/routes.test.tsx), and auth.ts on the real Better Auth (src/auth.test.ts)
vp run flows:web otp-sign-in             # the flow in a browser, against your dev server
vp run flows:web new-message             # a signed-out browser asks for the form's page, signs in, and is on it
vp run flows:ios new-message             # in the iOS app: signing in as a modal over the messages, then the form
vp run flows:web passkey                 # a passkey in a browser, with a fingerprint reader the flow touches
vp run flows:ios passkey                 # a passkey in the iOS app, with the simulator's Face ID
vp run flows:android passkey             # a passkey in the Android app, with the test keeper
curl https://hotwire.localhost/.well-known/apple-app-site-association   # what iOS asks, on port 443
vp run test:all                          # it in a browser and in both apps, on the test server
```

[`flows/otp-sign-in.yaml`](../example/flows/otp-sign-in.yaml) signs in with a wrong code, then the right one, and
signs out: in a browser, and on the Account tab of both apps, where "Sign out" is in a native menu. It reads the
code where you would, in Void's inbox: [`flows/otp.js`](../example/flows/otp.js) gets the inbox with Void's token
(`.void/dev-trigger-token`, which the tasks pass to Maestro), and takes the newest code sent to the address. The
test runs' server is a dev server for this reason ([Testing](testing.md)).

A page for a signed-in person is checked where the example has one, the form that sends a message.
[`flows/new-message.yaml`](../example/flows/new-message.yaml) asks for the form's page signed out, in a browser,
is sent to sign in, and comes back to the form. In the apps "Sign in to write a message" opens signing in as a
modal, and the messages load again with their form
([`flows/parts/writer.yaml`](../example/flows/parts/writer.yaml),
[`sign-in.yaml`](../example/flows/parts/sign-in.yaml)). `otp-sign-in.yaml` signs in on the account page and finds
the form on the messages; signs out and finds "Sign in to write a message" there; signs in from there and finds the
account. In a browser each is the next page asked for; in the apps each is another tab, which the app loaded again.

[`flows/passkey.yaml`](../example/flows/passkey.yaml) signs in with a code, adds a passkey, signs out, signs in
with the passkey, and deletes the account: in a browser and in both apps, and nothing of a run stays on the server.
A passkey needs a fingerprint or a face, which no flow has. So the command that runs a flow has a reader for its
device ([`tasks/reader.ts`](../example/tasks/reader.ts)), and the flow touches it with a step of its own
([`flows/touch.js`](../example/flows/touch.js)) after it presses the button. What the system asks and the touch are
parts of their own ([`flows/parts/passkey-make.yaml`](../example/flows/parts/passkey-make.yaml),
[`passkey-use.yaml`](../example/flows/parts/passkey-use.yaml)).

[`src/auth.test.ts`](../example/src/auth.test.ts) asks `auth.ts` itself, on Better Auth as it is installed with its
tables in memory, with a passkey the test makes as a device does (a key pair, and what WebAuthn has a device send):
the code that makes an account, the passkey that makes none signed out, a passkey added signed in (from the page,
from the phone apps, and one asked for somewhere else), the later code that takes nothing away, the session that is
too old to add a passkey, and deleting the account.

Where a test is about what comes after signing in, its account and session come from Better Auth's own test helpers
(`testUtils`, in `better-auth/plugins`: `createUser`, `saveUser`, `getAuthHeaders`), with no code and no email. The
test adds that plugin to its own instance, and `auth.ts` never has it: the helpers make a session for any account,
and Better Auth's source says to keep them out of an app's config. So no server has them, local or deployed, and no
route stands in for them, with a secret or without: a flow signs in as anyone does, and reads a code where the
email goes, in Void's inbox.

- **In a browser** the reader is Chrome's own virtual authenticator. The page's request waits for the touch, as it
  would at a real reader, and never reaches your Mac's Touch ID.
- **In the iOS app** iOS asks first in its own sheet ("Save a passkey?", then "Sign In"), which the flow presses,
  and then looks for a face. The reader tells the simulator that it knows a face, and at the touch, that it sees it.
  By hand, that is the Simulator's Features menu: Face ID, Enrolled, then Matching Face.
- **In the Android app** Android asks in its own sheet ("Create passkey to sign in to Hotwire?", then "Use your
  saved passkey for Hotwire", or a list to choose from when the emulator keeps several), which the flow presses.
  The test keeper asks for no finger, so the touch does nothing there. A run that stopped at the sheet leaves it up in
  the app's place; the reader closes it before the next flow.

Against a deployed app no flow signs in: the code is real email there, and a flow has no mailbox to read
([Deploying](deploying.md#checking-the-deployed-app)). So what nothing has checked by a flow: a passkey in either
app on a deployed address (iCloud Keychain against Apple's servers; Google Password Manager, with a Google account),
and either app on a phone.

## What breaks

| Symptom | Cause |
|---|---|
| "Sign in with Passkey" and "Add passkey" do nothing in a browser, and the console is empty | The controller is a bridge component, which loads only in an app with its native half: one with a browser half overrides `shouldLoad` |
| In the iOS app: "iOS gave no passkey (1004): Application with identifier … is not associated with domain …" | The name did not name the app when iOS asked, which it does as the app is installed. Nothing answered on the Mac's port 443 (no dev server was running, or another program has the port), or the app was built under another team than `APPLE_TEAM_ID`. Start the dev server, then `vp run ios` |
| In Safari on an iPhone, "Sign in with Passkey" or "Add passkey" goes grey, and the passkey sheet never opens | The page started the browser's passkey autofill as it loaded (`autocomplete="username webauthn"`, and a request with `mediation: "conditional"`). A tap must cancel that request before it asks, and Safari can stay on the cancelled one ([WebKit 305363](https://bugs.webkit.org/show_bug.cgi?id=305363), [273712](https://bugs.webkit.org/show_bug.cgi?id=273712)): every tap then hangs until Safari is closed and opened again. Under Turbo the request also outlives its page, so the next page's button hangs too. The example starts none: only a tap asks |
| After `vp run android`, the emulator shows its home screen under "Sign in another way", and the app is not open | The same autofill, started in the app's web view: `this.enabled` is still false there as a first page's controllers connect, so the browser's half ran in the app |
| In the Android app on a dev server, "Add passkey" opens "Create passkey on another device?" | Nothing on the emulator keeps a passkey for a name on your Mac: `vp run android` installs the example's test keeper and sends new passkeys to it ("Test passkeys" under Settings, "Passwords, passkeys & accounts") |
| `401` from `/api/auth/passkey/generate-register-options` | Signed out: an account is made by an email code, and a passkey added to it after |
| "Sign in again to add a passkey." | The session is older than a day (Better Auth's `freshAge`) |
| The form says the code is on its way, and none comes | Better Auth sends in the background: read the server's log |
| "neither SEND_EMAIL nor __VOID_PROXY is available", and no inbox printed when the dev server starts | Nothing Void scans imports `void/email`: keep it in `src/` |
| "'from' is required" in the log | No `email.from` in `void.config.ts` |
| `vp test` stops before any test: "exports is not defined", in `email-validator` | `auth.ts` imports `void/email` at its top: load it inside the hook |
| "Too many requests. Please try again later." on the email form, deployed | Better Auth's limit for the client's IP: 3 codes and 3 tries a minute |
| No limit on sending codes, deployed | The route calls `getAuth(c).api`, which skips it: call Better Auth's route (`authRoute`) |
| "Missing Better Auth secret" from `vp preview` | A production build needs `BETTER_AUTH_SECRET` in `.env`; a dev server has Void's own |
| "Content missing" where "Delete account" was, after deleting | The form answered inside its frame: it needs `data-turbo-frame="_top"`, as its answer is the signed-out page, which has no such frame |
| A passkey changed on one device doesn't show on another | The page doesn't follow `user:<id>`, or `src/live.ts` refuses it |
| `getOTP` of Better Auth's test helpers gives 43 characters, not the 6-digit code | The app keeps its codes hashed (`storeOTP: "hashed"`), and `getOTP` gives what is kept: read the email, as `src/auth.test.ts` does (what `src/email.ts` is given) |
| In the iOS app, signed in, the page opens scrolled, its top under the bar | The reload keeps the scroll the keyboard left: scroll to the top as the code is sent (`otp_input_controller.ts`) |
| "live: connection owner mismatch" in the log, after signing in or out | The page's live connection was opened by someone else: it must be opened again (`live-owner`) |
| In the phone apps, signed in on Account, the Messages tab still says "Sign in to write a message" | Each tab keeps the page it loaded until the app loads it again, which it does when a page names someone else: that takes the `<meta data-controller="bridge--session">` in the layout and the `session` component in the app ([Hotwire Native](hotwire-native.md#tabs)). An app built before the component lacks its native half: build it again (`vp run ios`, `vp run android`). Until then the button says who is signed in, and "Continue" loads the tab again ([above](#a-page-for-a-signed-in-person)) |
| In the iOS app's modal: "Error loading page. The page could not be loaded because Turbo is not present." | The modal's first page answered with a redirect to a historical location, which the modal's own web view followed: answer with a page, and a link to that location (`routes/login.tsx`) |
| `vp test` fails at "sends a signed-out visitor to sign in, from every address that is not open to anyone", with a new route's address | The route answered a signed-out visitor. It is a signed-in person's: start it with `signedIn(c)`. Or it is for anyone: name it in the test's list |
| `401` "Unauthorized" for a signed-out visitor | `requireAuth(c)` without `throwRedirect`: use `signedIn(c)` |
