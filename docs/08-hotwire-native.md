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
(`hotwire://fragment/web`, or `hotwire://fragment/web/modal/sheet` for a modal sheet); see the example's
`android_v1.json`. Keep the file names versioned (`ios_v1.json`), and serve old versions for as long as old app
builds use them. Changing the server's copy changes installed apps, with no release needed.

**It closes modals after forms.** After the form on `/messages/new` succeeds, a browser is redirected to `/`.
An app is redirected to `/refresh_historical_location` instead: it closes the modal and reloads the screen
under it, without ever showing that page. That is `refreshOrRedirect(c, "/")`. The apps also understand
`/recede_historical_location` (go back) and `/resume_historical_location` (close the modal and do nothing
else). The router answers all three with an empty page.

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

## Building the apps

Follow the getting-started guides for [iOS](https://native.hotwired.dev/ios/getting-started) (Xcode, the
`hotwire-native-ios` Swift package) and [Android](https://native.hotwired.dev/android/getting-started) (Android
Studio, `dev.hotwire:core` and `dev.hotwire:navigation-fragments`). Set the start location to your server:

| Server | URL |
|---|---|
| Deployed | The `*.workers.dev` URL from `void deploy`, or your domain |
| Dev server, iOS simulator | `http://localhost:5173` |
| Dev server, Android emulator | `http://10.0.2.2:5173` (allow cleartext HTTP in the debug build) |
| Dev server, a phone on your network | `npm run dev -- --host`, then your computer's address |

Load the path configuration from both a file bundled in the app and the server
(`/configurations/ios_v1.json`), so the app starts offline and still takes changes from the server.

## Check, without the apps

```sh
curl -A 'Hotwire Native iOS;' localhost:5173/          # no <nav> in the page
curl -i -A 'Hotwire Native iOS;' -X POST --data-urlencode body=hi -d standalone=1 localhost:5173/messages
                                                       # 303 to /refresh_historical_location
curl localhost:5173/configurations/ios_v1.json
```

`npm test` checks the first two ([Testing](09-testing.md)).
