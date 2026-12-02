# Hotwire Native

[Hotwire Native](https://native.hotwired.dev) builds iOS and Android apps around the same pages. Each page
opens as a native screen, with native navigation, modals and a top bar. The web app stays the product, and
the server adds a few small things for the apps.

## What the server does for the apps

**It tells them apart.** Their user agent contains `Hotwire Native`. [`src/turbo.tsx`](../example/src/turbo.tsx)'s
`isNative(c)` checks for it, and the layout leaves out the web navbar, because the apps draw their own top bar,
titled with the page's `<title>`.

**It serves navigation rules.** The apps fetch a *path configuration*: JSON rules that match URL paths and say
how to open them. The example serves them as static files from `public/configurations/`:

```json
{
  "settings": {},
  "rules": [
    { "patterns": [".*"], "properties": { "context": "default", "pull_to_refresh_enabled": true } },
    { "patterns": ["/new$"], "properties": { "context": "modal", "pull_to_refresh_enabled": false } }
  ]
}
```

So `/messages/new` opens as a modal. Later rules override earlier ones. Android also needs a `uri` on each rule
(`hotwire://fragment/web`, which a `modal` context opens full screen, as on iOS; or
`hotwire://fragment/web/modal/sheet` for a bottom sheet, which leaves the page behind it reachable); see the
example's `android_v1.json`. Keep the file names versioned (`ios_v1.json`), and serve old versions for as long as old app
builds use them. Changing the server's copy changes installed apps, with no release needed.

**It closes modals after forms.** After the form on `/messages/new` succeeds, a browser is redirected to `/`.
An app is redirected to `/refresh_historical_location` instead: it closes the modal and reloads the screen
under it, without ever showing that page. That is `refreshOrRedirect(c, "/")`. The apps also understand
`/recede_historical_location` (go back) and `/resume_historical_location` (close the modal and do nothing
else). The router answers all three with a few words of HTML: Turbo follows a form's redirect only to an HTML
page, so an empty or plain-text answer leaves the modal open.

Reference: https://native.hotwired.dev/reference/path-configuration and
https://native.hotwired.dev/reference/navigation

## Bridge components

A bridge component lets the page ask the app for a native control. It is a Stimulus controller on the web, and
a Swift class and a Kotlin class with the same name in the apps.
[`src/controllers/bridge/button_controller.ts`](../example/src/controllers/bridge/button_controller.ts) asks
for a native top-bar button:

```tsx
<a href="/messages/new" data-controller="bridge--button" data-bridge-title="New">New message</a>
```

In a browser, or an app without the component, nothing changes: it stays a link. In an app that has the
"button" component, the app shows a native button, and `src/app.css` hides the web link:

```css
[data-bridge-components~="button"] [data-controller~="bridge--button"] { display: none; }
```

The native halves are written in the apps
([iOS](https://native.hotwired.dev/ios/bridge-components), [Android](https://native.hotwired.dev/android/bridge-components)).
The bridge library has no TypeScript types, so the example declares what it uses in
`src/hotwire-native-bridge.d.ts`.

## Running the apps

Both apps are in [`example/native/`](../example/native). On a Mac, in the app's directory (where its `mise.toml`
is):

```sh
mise install            # once: Node, Java, XcodeGen, Maestro, mkcert, Android's command-line tools
mise run setup          # once: npm packages, Chromium, the https certificate, the iOS simulator, the Android SDK
mise run dev:workspace  # everything running, side by side; leave it open
```

`dev:workspace` starts the dev server, opens the web app in a window of its own, starts the Android emulator and the
iOS simulator (Device Hub, in Xcode 27) with the apps installed and pointed at the dev server, and tiles the three
windows (macOS asks once for Accessibility access for your terminal). Run it again any time: it builds an app only when
its Swift or Kotlin changed, so it is back in seconds.

Then most changes need no restart:

| You change | It shows |
|---|---|
| A page, a view, the router, a helper (server code) | In the browser and both apps, by itself: the dev server tells every open page, which refreshes with Turbo's morph (`hotwireRefresh` in `vite.config.ts`) |
| CSS, a Stimulus controller (browser code) | In the browser and both apps, by itself (Vite's hot updates) |
| A path configuration | `mise run reload:apps`: both apps open again, without building |
| Swift or Kotlin | `mise run ios` or `mise run android`: builds, installs, opens |

`mise run ios` and `mise run android` alone run one app. To run them against a deployed app instead, give its address:
`HOTWIRE_URL=https://my-app.example.workers.dev mise run ios`.

### https

The dev server is https (`https://localhost:5173`; the Android emulator reaches it at `https://10.0.2.2:5173`), with a
certificate from [mkcert](https://github.com/FiloSottile/mkcert)'s local CA, made when missing. The apps trust that
CA by themselves: `ios.sh` adds it to the simulator (`xcrun simctl keychain … add-root-cert`), and Android debug
builds carry it (`res/raw/dev_ca.pem`, named by `res/xml/network_security_config.xml`). `mise run setup:certs` adds it
to your Mac's browsers too, and asks for your password once.

| | iOS | Android |
|---|---|---|
| The project | `native/ios/project.yml`: [XcodeGen](https://github.com/yonaskolb/XcodeGen) writes the Xcode project from it, so none is kept | `native/android/`: a Gradle project, with its wrapper |
| The app | `App/AppDelegate.swift`, `App/SceneDelegate.swift` | `ExampleApplication.kt`, `MainActivity.kt` |
| The bridge component | `App/ButtonComponent.swift` | `ButtonComponent.kt` |
| The path configuration it starts with | `public/configurations/ios_v1.json`, the server's own file | `public/configurations/android_v1.json`, the server's own file |
| The server's address | `HOTWIRE_URL`, a build setting | `-Photwire.url`, a Gradle property |

Both apps have the same identifier, `dev.hotwireskills.example`. Neither needs signing to run in the simulator or the
emulator.

## Testing the apps

```sh
mise run test:ios
mise run test:android
mise run test            # web, iOS and Android
```

build the web app and serve the build (`vp preview`, port 4173), install each app pointed at it, and run the
[Maestro](https://maestro.dev) flows in [`native/flows/`](../example/native/flows) on it, one set of flows for
both. They open the app, check that the native top bar shows the page's title and the web navbar is gone,
tap the native "New" button that the bridge component asked for, send a message from the modal the path
configuration opens, and check that the modal closes and the message is listed. Another flow checks that an empty
message gets its error.

While you work on a flow, skip the build: with the workspace running, run the flows on the app as it is, or one
flow, or keep one running again on every save:

```sh
mise run flows:ios                        # every flow, on the app already running
mise run flows:android send-message       # one flow: native/flows/send-message.yaml
mise run flows:watch:ios send-message     # again whenever the flow file is saved
```

When a flow fails, its screenshots and the screen's elements for each step are in `native/.maestro/` (CI keeps
them as an artifact).
`maestro studio` shows the running app's elements, to write a step against.

## Check, without the apps

```sh
curl -A 'Hotwire Native iOS;' localhost:5173/          # no <nav> in the page
curl -i -A 'Hotwire Native iOS;' -X POST --data-urlencode body=hi -d standalone=1 localhost:5173/messages
                                                       # 303 to /refresh_historical_location
curl localhost:5173/configurations/ios_v1.json
```

`npm test` checks the first two ([Testing](09-testing.md)).
