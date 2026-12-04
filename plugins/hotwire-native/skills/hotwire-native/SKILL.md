---
name: hotwire-native
description: Use when building iOS or Android apps with Hotwire Native around a Turbo web app — the server side (path configuration JSON, telling native requests apart by user agent, recede/refresh/resume redirects, modals, page titles), bridge components (the Stimulus web half and the Swift/Kotlin half), native screens, and pointing the apps at a local or deployed Void server.
---

# Hotwire Native

Hotwire Native apps are thin iOS (Swift) and Android (Kotlin) shells. They show the Turbo web app in web
views and give it native navigation: each visit is a native screen on a stack, and modals, tabs and the
top bar are native. The web app stays the product. The server adds a few small things for the apps, and
the apps add native pieces only where the web is not enough. Read the page before changing that part:

- Overview: https://native.hotwired.dev/overview/how-it-works (`basic-navigation`, `path-configuration`,
  `bridge-components`, `native-screens`)
- Reference: https://native.hotwired.dev/reference/navigation, `/reference/path-configuration`,
  `/reference/bridge-components`, `/reference/bridge-installation`
- Platform guides: https://native.hotwired.dev/ios/getting-started and
  https://native.hotwired.dev/android/getting-started (and `…/path-configuration`, `…/bridge-components`,
  `…/native-screens`, `…/configuration`)
- As Markdown: `https://raw.githubusercontent.com/hotwired/hotwire-native-site/main/_source/reference/navigation.md`
  (and the other files under `_source/{overview,reference,ios,android}/`)

Versions: hotwire-native-ios 1.3, hotwire-native-android 1.4, and `@hotwired/hotwire-native-bridge` 1.2
for the web.

## What the server does for the apps

| Concern | Server side | In the example (`src/turbo.tsx`, `routes/`) |
|---|---|---|
| Telling the apps apart | Their user agent contains `Hotwire Native` (legacy apps: `Turbo Native`), then `iOS` or `Android`, then `bridge-components: [button form …]` | `isNative(c)`: `/(Turbo\|Hotwire) Native/` |
| The top bar | The apps title each screen with the page's `<title>` and draw their own back button. Leave out the web navbar when `isNative(c)` | `Layout` renders no `<nav>` for the apps |
| Navigation rules | Path configuration JSON at a versioned URL per platform: `/configurations/ios_v1.json`, `/configurations/android_v1.json`. Keep old versions served for old app builds; a breaking change is a new `_v2` file | `public/configurations/*.json` |
| Closing a modal or going back after a form | Redirect to `/recede_historical_location` (pop the screen or dismiss the modal), `/refresh_historical_location` (pop or dismiss, then reload the screen below) or `/resume_historical_location` (dismiss and do nothing more). The apps (1.2+) act on the redirect and never show the page. A browser gets the ordinary redirect. **The three paths answer with a few words of HTML** (turbo-rails: "Going back…"): Turbo follows a form's redirect only to HTML, so an empty or `text/plain` answer leaves the modal open | `refreshOrRedirect(c, "/")`, and the three paths answer `c.html("Refreshing…")` and so on |
| Forms that open as a modal | A page of its own (`/messages/new`), with the path rule `"/new$"` set to `"context": "modal"`. After it, redirect (never stream) | `NewMessage`, the `standalone` field |

## Path configuration

```json
{
  "settings": {},
  "rules": [
    { "patterns": [".*"], "properties": { "context": "default", "pull_to_refresh_enabled": true } },
    { "patterns": ["/new$", "/edit$"], "properties": { "context": "modal", "pull_to_refresh_enabled": false } }
  ]
}
```

- The rules are read in order, and a later match overrides an earlier one. The first rule is the default
  for every path.
- `context` is `default` or `modal`. `presentation` is `default`, `push`, `pop`, `replace`, `replace_root`,
  `clear_all`, `refresh` or `none`. The navigation reference has a table of what each combination does in
  each state.
- **Android needs `uri` on every rule**: `"hotwire://fragment/web"` for web screens (with `"context":
  "modal"`, a full-screen modal, as on iOS), `"hotwire://fragment/web/modal/sheet"` for a bottom sheet, or
  the `uri` of a native destination (`@HotwireDestinationDeepLink`). A bottom sheet leaves the page behind it
  on screen and in the accessibility tree, so its fields need labels of their own, and UI tests can reach
  the page behind. iOS has `view_controller` (native screens), and `modal_style`
  (`large`, `medium`, `full`, `page_sheet`, `form_sheet`).
- `settings` is free-form app configuration, such as feature flags, that the apps read.
- The apps bundle a copy of the file and load the server's copy after it:
  `Hotwire.loadPathConfiguration(from: [.file(local), .server(remote)])` on iOS, and
  `Hotwire.loadPathConfiguration(context, PathConfiguration.Location(assetFilePath = …, remoteFileUrl = …))`
  on Android. A change on the server reaches apps that are already installed.

## Bridge components

A bridge component is a Stimulus controller on the web and a class with the same `name` in each app. The web
half says what it has (`send("connect", data, callback)`), and the native half draws it natively and replies
when it is used.

Before writing one, take it from [joemasilotti/bridge-components](https://github.com/joemasilotti/bridge-components)
(MIT): alert, button, form, haptic, menu, review-prompt, search, share, theme and toast, each as an npm package's
controller (`@joemasilotti/bridge-components`), a Swift package and a JitPack library, one version for the three.

| Part | Rule |
|---|---|
| Web | `application.register("bridge--button", ButtonBridgeController)` for each one used; the package has no types, so declare the classes (`declare module "@joemasilotti/bridge-components"`) |
| iOS | Swift package `https://github.com/joemasilotti/bridge-components`; `import BridgeComponents`; `Hotwire.registerBridgeComponents(Bridgework.coreComponents + [YourComponent.self])` |
| Android | `maven("https://jitpack.io") { content { includeGroup("com.github.joemasilotti") } }`; `implementation("com.github.joemasilotti:bridge-components:v<version>")`; `compileSdk` 36; `Hotwire.registerBridgeComponents(*Bridgework.coreComponents, …)` |
| Versions | Its Package.swift and Gradle file name the Hotwire Native versions it takes (0.14.0: iOS 1.2 to 1.3; Android declares 1.2 to 1.3, and runs on 1.4.1) |
| Top bar | `button`, `form`, `menu` and `share` each set the top bar's right item, and the last one wins: one of them to a screen |
| Android screens | Its Android halves cast the screen to `HotwireFragment`: a bottom-sheet destination (`HotwireWebBottomSheetFragment`) is not one, and crashes them |
| Toast, alert, review-prompt | Shown by an action on a click (`data-action="bridge--toast#show"`); to show a server's notice as the page loads, extend the controller and call `show` from `connect` |
| Theme | Its web half sends `""` for the device's setting, which neither app decodes, so an app set dark stays dark: send `{ theme: null }` from a web half of your own |
| Theme on Android | A new night mode makes the activity again: save the open tab (`onSaveInstanceState`) and pass it to `HotwireBottomNavigationController.load(tabs, selectedTabIndex)`, or the bar shows one tab over another's page |
| Toast in a flow | Neither app's toast is where Maestro reads (iOS draws it over the window, Android's system draws it): `takeScreenshot` right after the tap, never `assertVisible` |
| Search | Dispatches `bridge--search:queried` (`event.detail.query`) on window for each change: filter on the page |
| Pro | Barcode scanner, location, NFC and others have web halves in the package but native halves only in the paid Pro set, whose licence forbids a public repository |

A component of your own looks like this:

```ts
// src/controllers/bridge/button_controller.ts  →  data-controller="bridge--button"
import { BridgeComponent } from "@hotwired/hotwire-native-bridge";

export default class extends BridgeComponent<HTMLElement> {
  static component = "button";

  connect() {
    super.connect();
    const title = this.bridgeElement.bridgeAttribute("title");
    this.send("connect", { title }, () => this.element.click());
  }
}
```

```html
<a href="/messages/new" data-controller="bridge--button" data-bridge-title="New">New message</a>
```

- `static component` must equal the native component's name (`override class var name: String {
  "button" }` in Swift, `BridgeComponentFactory("button", ::ButtonComponent)` in Kotlin). Each app registers
  its components: `Hotwire.registerBridgeComponents([ButtonComponent.self])` on iOS, and
  `Hotwire.registerBridgeComponents(BridgeComponentFactory("button", ::ButtonComponent))` on Android.
- Put bridge controllers in `controllers/bridge/`. They register as `bridge--name`.
- In a browser, or in an app without that component, the controller doesn't load (`static get shouldLoad()`
  reads the app's user agent), and the element stays as it is: a working link, button or form. A controller with
  work to do in a browser too (a passkey: WebAuthn there, the system's sheet in an app) overrides it,
  `static get shouldLoad() { return true }`, and asks `this.enabled` which half runs: without that, its buttons do
  nothing in a browser, and nothing says why.
- `this.enabled` is false until the app has registered its bridge, which on an app's first page is after
  `connect()`. So what such a controller does as it connects asks the user agent
  (`static get inApp() { return super.shouldLoad }`), never `this.enabled`: or the browser's half starts in the
  app. Messages sent that early are kept and sent when the bridge is ready.
- Where the app draws the control natively, hide the web one. The bridge marks `<html
  data-bridge-components="button …">`, so:
  `[data-bridge-components~="button"] [data-controller~="bridge--button"] { display: none; }`.
- `data-bridge-title`, `data-bridge-disabled` (`true`, `ios`, `android`) and any `data-bridge-*` are read
  through `this.bridgeElement`. Use `data-controller-optout-ios` and `data-controller-optout-android` to turn
  a component off on one platform.
- The package ships no TypeScript types. The example declares the parts it uses in
  `src/hotwire-native-bridge.d.ts` (and the library's in `src/bridge-components.d.ts`).
- A component can answer: the web half's `this.send(event, data, (message) => …)` gets the app's
  `reply(to: event, with: data)` (iOS) or `replyTo(event, data)` (Android). The example's `passkey` component sends
  the WebAuthn options, the app asks the system for the passkey, and replies with it (the guide's [Signing in](https://github.com/joeblew999/hotwire-skills/blob/main/docs/sign-in.md)).
- On iOS a system delegate that must be an `NSObject` (`ASAuthorizationControllerDelegate` and others) can't be the
  component, which is not one ("cannot declare conformance to 'NSObjectProtocol'"): make it a small `NSObject` the
  component keeps until it answers, as `PasskeyComponent.swift` does.
- A native passkey needs the domain to name the app. iOS: an Associated Domains entitlement
  (`webcredentials:<domain>`) and the server's `/.well-known/apple-app-site-association`. That works on a local dev
  server too: `?mode=developer` on the entitlement makes the simulator ask the Mac itself, on port 443 whatever the
  pages' port, for an app built under the team the file names. iOS says the passkey was asked for at
  `https://<domain>`, without a port, which the server must accept. Android: Digital Asset Links
  (`/.well-known/assetlinks.json`, which Google must be able to retrieve), and an app on the device that keeps
  passkeys (a credential provider): Google Password Manager, which can't read a name on your Mac, so for one the
  example installs a small test provider of its own beside it. Android says the passkey was asked
  for by the app's signing certificate (`android:apk-key-hash:<its SHA-256, base64url>`), which the server must
  accept: for a debug build, the debug key's.
- Show the system's own reason when it gives no passkey (`localizedFailureReason`, the exception's message): a
  fixed text hides which part is missing.
- Message data crosses to Swift and Kotlin as JSON. Change the web and native halves of a message
  together, because a field that only one side knows is dropped silently.

## A working pair of apps

[`example/native/`](https://github.com/joeblew999/hotwire-skills/tree/main/example/native) has both apps as text, a
few files each. How they are run against a dev server, built and tested, with which commands, is the guide's page:
https://github.com/joeblew999/hotwire-skills/blob/main/docs/hotwire-native.md (the `hotwire` plugin has it as
`hotwire-native.md`). What holds for any pair of apps:

- iOS: `native/ios/project.yml` ([XcodeGen](https://github.com/yonaskolb/XcodeGen); no Xcode project kept). The
  server's address is a build setting (`HOTWIRE_URL`) read from Info.plist, and the bundled path configuration is the
  server's own `public/configurations/ios_v1.json`, a resource in project.yml.
- Android: `native/android/` (Gradle, wrapper kept). The address is a Gradle property (`-Photwire.url`, a
  `BuildConfig` field), `Hotwire.registerFragmentDestinations(HotwireWebFragment::class,
  HotwireWebBottomSheetFragment::class)`, and the assets directory is the server's `public/`.
- https in development: a certificate from a local CA (mkcert) for the names the apps open. The simulator
  trusts the CA through `xcrun simctl keychain <udid> add-root-cert`, Android debug builds through `res/raw/dev_ca.pem`
  and `network_security_config.xml`.
- The dev server must not watch the native projects (`server.watch.ignored` in vite.config.ts; `@source not
  "../native"` for Tailwind), or every native build reloads the apps' pages.
- Android: write the web view's cookies to the device when the app leaves the screen
  (`CookieManager.getInstance().flush()` in the activity's `onStop`). A web view writes them only every so often, so
  an app closed right after signing in, or after a choice kept in a cookie, starts again without it.

## Testing the apps with Maestro

- One set of flows for both apps and the browser, as the pages are the same HTML: `appId: ${APP}`, passed with
  `maestro test -e APP=…` (the app's id, or in a browser the server's address). What only the apps draw is a step
  under `runFlow: when:` (`platform: iOS`, `platform: Android`, `true: ${maestro.platform != 'web'}`). Maestro's
  command line runs a flow in a browser only when its header says `url`: give the browser a two-line flow with
  that header that runs the real one (`runFlow: file:`). A shell variable reaches a flow only through `-e` or a
  `MAESTRO_` prefix.
- A field's label (`aria-label`) is its text in the apps and its `id` in a browser; its placeholder is read on iOS
  and in a browser, not on Android.
- An Android emulator's keyboard brings up Gboard's "Try out your stylus" at its first opening after each start,
  which takes what is typed: `adb shell settings put secure stylus_handwriting_enabled 0` once it has booted.
- Test against a server of the tests' own, with data of its own, on devices of the tests' own: an app left on the
  developer's device, pointed at a test server that has stopped, fails at their next tap.
- A step sees only what is on screen, so assert on what the page shows without scrolling (the example lists the
  newest message first), and end each check with a `takeScreenshot`.
- Start each flow with `extendedWaitUntil` on the first screen (a cold device is slow), and wait for a form's button
  before using it (Android's web view fills its accessibility tree after the page).
- Tap the submit button rather than pressing Enter, which Android can deliver to the page under a closing modal.
- After a step that changes Android's night mode, check nothing on the page until the app has started again
  (`launchApp`): the activity is made again, and what Maestro reads of the page can then lack whole parts that are
  on the screen. Until then only wait, with an `optional` step on Android, so the page has its answer before the
  app stops.
- Type in a `retry` that asserts the field holds the text: a new simulator's keyboard drops the first letters while
  it first opens.
- What an app can't show, a flow's script reads from the server: the example's sign-in flow reads its code from the
  dev server's email inbox.
- Simulators and emulators on hosted CI runners are too slow and too often gone to gate a pull request: run the
  flows in the phone apps on a Mac.

## Running the apps against any server

- The apps' start location (each tab's `url` in `HotwireTab(title:image:url:)` on iOS, and each tab's
  `NavigatorConfiguration(name, startLocation, navigatorHostId)` on Android) is the deployed URL that `void deploy`
  prints, or the dev server.
- Tabs: `HotwireTabBarController().load(tabs)` as the window's root on iOS; on Android
  `HotwireBottomNavigationController(activity, bottomNavigationView).load(tabs)` and `navigatorConfigurations() =
  tabs.navigatorConfigurations`, with a navigator host per tab in the layout. Each tab keeps its own stack, and
  Android hides the bar for a modal. Every tab loads its page when the app starts and keeps it: when someone signs
  in or out on one tab, load the others again (iOS `tabBarController.navigator(for: tab)?.reload()`; Android
  `delegate.findNavigatorHost(id)?.navigator?.reset()`), told by a bridge component of your own that sends whom
  each page is for. The tabs are the web navbar's pages (`src/components/nav.tsx`), which the layout
  leaves out for the apps.
- Local: one address for the browser and both apps, a name under `.localhost` (`https://hotwire.localhost:5173`). The
  iOS simulator shares the Mac's network; `adb reverse tcp:5173 tcp:5173` gives the Android emulator the Mac's port
  (on 127.0.0.1: the dev server listens there, not only on `::1`). A name for each environment keeps their cookies
  and passkeys apart, which a port does not. A phone on the
  network needs `vp dev --host` and the computer's address. Android 1.4 opens only the start location's
  origin in the app; other origins open in a browser tab unless trusted (Android "Origin Trust").
- Without the apps, a request with the apps' user agent shows what they would get:
  `curl -A 'Hotwire Native iOS; bridge-components: [button];' https://hotwire.localhost:5173/`.

## Rules

- **Web first.** Ship a screen as web. Add a bridge component when the screen needs a native control, and
  a native screen when the web cannot do it well. Each of these is a choice for one screen, never the
  default.
- **The server decides navigation.** Path rules and historical-location redirects drive it, never app
  code that matches URLs. A new rule is a server deploy, not an app release.
- **The same HTML for both.** Branch on `isNative(c)` only for what the apps draw themselves (the navbar and
  dock, an install banner), never for content.
- **Light or dark is one choice for both.** The native bars follow the phone by themselves (iOS; Android with
  a `DayNight` theme), and the page does through `prefers-color-scheme` (daisyUI's `light` and `dark`). A switch
  in the page sets `data-theme` and tells the apps with the `theme` bridge component, so the bars and the page
  never disagree.
