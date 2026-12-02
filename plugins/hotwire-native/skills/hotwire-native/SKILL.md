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

| Concern | Server side | In the example (`src/turbo.tsx`, `src/app.tsx`) |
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
  asks the bridge), and the element stays as it is: a working link, button or form.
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
  the WebAuthn options, the app asks the system for the passkey, and replies with it (`12-sign-in.md`).
- On iOS a system delegate that must be an `NSObject` (`ASAuthorizationControllerDelegate` and others) can't be the
  component, which is not one ("cannot declare conformance to 'NSObjectProtocol'"): make it a small `NSObject` the
  component keeps until it answers, as `PasskeyComponent.swift` does.
- Native passkeys need the domain tied to the app (iOS Associated Domains `webcredentials:`, Android Digital Asset
  Links), so they can't work against `localhost` or `10.0.2.2`: sign in with the email code there.
- Message data crosses to Swift and Kotlin as JSON. Change the web and native halves of a message
  together, because a field that only one side knows is dropped silently.

## The apps in this repo (a Mac)

[`example/native/`](https://github.com/joeblew999/hotwire-skills/tree/main/example/native) has both apps as text,
built and run by Vite+ tasks (`run.tasks` in `vite.config.ts`, `vp run <task>`), with the tools from the app's own
`example/mise.toml` (Node, Vite+, Java 21, XcodeGen, Maestro, mkcert and Android's command-line tools), so an app
copied from the example has them too:

| Command | Does |
|---|---|
| `mise install`, `vp install`, `vp run setup` | The tools; the npm packages; then mkcert's CA trusted (`setup:certs`), an iPhone simulator and the tests' "Hotwire Test", the Android SDK packages and the `hotwire` and `hotwire-test` emulators |
| `vp run workspace` | The dev server (in that terminal, if it starts it), the web app's own window, the `hotwire` emulator and an iPhone simulator (Device Hub) with the apps, tiled. Run again at any time: builds an app only when its files or address changed (Vite Task's cache). A server-code change morphs every open page, apps included, and a path configuration change opens the apps again (`hotwireRefresh` in vite.config.ts) |
| `vp run ios` / `vp run android` | With the dev server running: `vp run build:ios HOTWIRE_URL=…` (`generate:ios`, XcodeGen, then `xcodebuild`) or `build:android -Photwire.url=…` (`./gradlew assembleDebug`), cached by Vite Task on the app's files and that argument; then install and open on the mode's device. `HOTWIRE_URL=…` for a deployed server |
| `… --mode agent` | Any of these but the workspace, for an agent beside the developer: its dev server (`vp dev --mode agent`, port 5174, data in `.void/agent`) and the test devices |
| `vp run flows:ios [flow] [--watch]` / `vp run flows:android …` | The fast loop: the flows (or one, `send-message`) on the workspace's app, against the dev server; no build. `--watch` runs again on every save (`maestro test --continuous`) |
| `vp run test:ios` / `vp run test:android` | On the tests' own devices ("Hotwire Test" and `hotwire-test`, each in its own window), started and stopped by the run: the test server (a dev server in test mode) with data of its own, the app built against it, then the Maestro flows in `native/flows/` (one set for both apps, `appId: ${APP_ID}`, passed with `maestro test -e APP_ID=…`). The workspace is never touched |

- https in dev: mkcert's certificate for localhost, 127.0.0.1 and 10.0.2.2, made by vite.config.ts (`devHttps`) for `vp dev`
  and `vp preview`; the simulator trusts its CA through
  `xcrun simctl keychain <udid> add-root-cert`, Android debug builds through `res/raw/dev_ca.pem` and
  `network_security_config.xml`.
- iOS: `native/ios/project.yml` (XcodeGen; no Xcode project kept), the address is the `HOTWIRE_URL` build setting
  read from Info.plist, and the bundled path configuration is
  `public/configurations/ios_v1.json` itself (a resource in project.yml).
- Android: `native/android/` (Gradle, wrapper kept), the address is `-Photwire.url` (a `BuildConfig` field), `Hotwire.registerFragmentDestinations(HotwireWebFragment::class,
  HotwireWebBottomSheetFragment::class)`, and the assets directory is the server's `public/`.
- Maestro: the MCP server (`inspect_screen`, `take_screenshot`, `run`) to look at an app and write or fix a flow
  step by step; the tasks (`flows:*`, `test:*`, `vp run docs:publish`) to run flows, at no token cost per step. Each
  flow ends its check with a `takeScreenshot`; `docs:publish` puts the screenshots and a video of each flow on the
  `docs-media` release, which `docs/11-flows.md` shows (never in git).
- Maestro flows: a step sees only what is on screen, so assert on what the page shows without scrolling (the example
  lists the newest message first). A shell variable reaches a flow only through `-e` or a `MAESTRO_` prefix.
  Start each flow with `extendedWaitUntil` on the first screen (a cold CI device is slow), and wait for a
  form's button before using it (Android's web view fills its accessibility tree after the page). Tap the
  submit button rather than pressing Enter, which Android can deliver to the page under a closing modal. Type
  in a `retry` that asserts the field holds the text: a new simulator's keyboard drops the first letters while it
  first opens.
  The `--test` runs serve the app from a Void dev server in Vite's test mode (port 4173; its own `.void/test`,
  emptied first, and `VOID_REMOTE=0`; it watches no files, and its inbox holds the email the app sends, which the
  flows read with `APP_URL` and `INBOX_TOKEN`, as `tests/otp.js` does), not the developer's dev server, on devices of
  their own: an app on the developer's device left pointed at the stopped test server would fail at
  their next tap.
- The tasks are TypeScript in `tasks/` that Node runs as it is (`node tasks/ios.ts`), type-checked by `vp check`
  through `tasks/tsconfig.json`. What they make is in `.dev/`.
- The dev server must not watch `native/` (`server.watch.ignored` in vite.config.ts; `@source not "../native"` for
  Tailwind), or every native build reloads the apps' pages.

## Running the apps against any server

- The apps' start location (each tab's `url` in `HotwireTab(title:image:url:)` on iOS, and each tab's
  `NavigatorConfiguration(name, startLocation, navigatorHostId)` on Android) is the deployed URL that `void deploy`
  prints, or the dev server.
- Tabs: `HotwireTabBarController().load(tabs)` as the window's root on iOS; on Android
  `HotwireBottomNavigationController(activity, bottomNavigationView).load(tabs)` and `navigatorConfigurations() =
  tabs.navigatorConfigurations`, with a navigator host per tab in the layout. Each tab keeps its own stack, and
  Android hides the bar for a modal. The tabs are the web navbar's pages (`src/views/nav.tsx`), which the layout
  leaves out for the apps.
- Local: the iOS simulator reaches the dev server at `https://localhost:5173`, the Android emulator at
  `https://10.0.2.2:5173` (the Mac's 127.0.0.1: the dev server listens there, not only on `::1`). A phone on the
  network needs `vp dev --host` and the computer's address. Android 1.4 opens only the start location's
  origin in the app; other origins open in a browser tab unless trusted (Android "Origin Trust").
- Without the apps, a request with the apps' user agent shows what they would get:
  `curl -A 'Hotwire Native iOS; bridge-components: [button];' localhost:5173/`.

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
