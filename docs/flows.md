# What the flows show

Each Maestro flow ([Testing](testing.md)) takes a screenshot at the moment it checks, with a `takeScreenshot`
step, and each phone flow is recorded as a video. These are those, from the test runs: the test server with empty
data, in Chromium, on the "Hotwire Test" iPhone simulator and on the `hotwire-test` Android emulator.

They are not in git: they are files of the repository's
[`docs-media` release](https://github.com/joeblew999/hotwire-skills/releases/tag/docs-media), which each publish
replaces, and this page links them there. GitHub shows the screenshots in the page; it plays no video in a page, so
a video opens in the browser. Maestro records no web flow yet, so the web app has screenshots only.

They are this repository's, not the app's, so their tasks are at the repository's root (`vite.config.ts` there, with
`gh` from its `mise.toml`):

```sh
vp run docs:publish   # on a Mac: every test of the example and a video of each phone flow, made again, then uploaded
vp run docs:upload    # only the upload, of what the example's last runs left in example/.dev/
vp run check          # with the plugins' check: every file this page links is on the release (CI runs it)
```

An upload replaces the files of the same names, and deletes the release's files that are no longer made. A file on the
release that no page links only warns: one release serves every branch.

A new flow or a changed screen: give the flow a `takeScreenshot` where it checks, link the screenshot, and a phone
flow's videos, here (`<shot>-<platform>.png`, `<flow>-<platform>.mp4`), and run `vp run docs:publish`.

## The web app

### Following links

[`turbo-drive.yaml`](../example/tests/turbo-drive.yaml): Turbo Drive follows the links ([Pages](pages.md)).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/turbo-drive-web.png" width="540" alt="The About page in Chromium">

### The inline form

[`inline-form.yaml`](../example/tests/inline-form.yaml): the message appears in place, from the form's Turbo
Stream answer, with the "Message sent." notice that came with it ([Forms](forms.md)).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/inline-form-web.png" width="540" alt="A message added in place above the list">

### The form on its own page

[`standalone-form.yaml`](../example/tests/standalone-form.yaml): the form redirects to the messages, and the footer
shows the D1 bookmark the page was read at ([Forms](forms.md#seeing-your-own-message)). The test runs' data
center is Cloudflare's local placeholder, DFW.

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/standalone-form-web.png" width="540" alt="The footer with the data center and the D1 bookmark">

### Live updates

[`live-updates.yaml`](../example/tests/live-updates.yaml): a message from another browser reaches the open page,
once ([Live updates](live-updates.md)).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/live-updates-web.png" width="540" alt="A broadcast message at the top of the list">

### The stats frame

[`stats-frame.yaml`](../example/tests/stats-frame.yaml): the lazy frame loads when it comes into view
([Frames](frames.md)).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/stats-frame-web.png" width="540" alt="The stats frame with its count">

### Searching the messages

[`search-messages.yaml`](../example/tests/search-messages.yaml): the search field filters the list on the page, a
message that arrived live included ([Hotwire Native](hotwire-native.md#bridge-components): in the apps, a native
search bar does it).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/search-messages-web.png" width="540" alt="The messages filtered by a search">

### The appearance

[`about.yaml`](../example/tests/about.yaml): the About page's switch turns every page dark, from a cookie the server
reads ([Styling](styling.md#themes)).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/about-dark-web.png" width="540" alt="The About page, dark">

### Signing in

[`otp-sign-in.yaml`](../example/tests/otp-sign-in.yaml): a wrong code shows Better Auth's error, the code from the
email in Void's inbox signs in, and the messages still arrive live, signed in ([Signing in](sign-in.md)).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/otp-sign-in-web.png" width="540" alt="The account page, signed in, with no passkeys yet">

## The phone apps

The same flows on both ([Hotwire Native](hotwire-native.md)).

### Sending a message

[`send-message.yaml`](../example/native/flows/send-message.yaml): the native New button opens the form as a modal,
whose Send is native too, and sending closes it, reloads the list and shows "Message sent." as a native toast.

| iOS | Android |
|---|---|
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/send-message-modal-ios.png" width="250" alt="The form in a modal on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/send-message-modal-android.png" width="250" alt="The form in a modal on Android"> |
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/send-message-toast-ios.png" width="250" alt="Message sent, as a native toast on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/send-message-toast-android.png" width="250" alt="Message sent, as a native toast on Android"> |
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/send-message-ios.png" width="250" alt="The new message in the list on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/send-message-android.png" width="250" alt="The new message in the list on Android"> |
| [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/send-message-ios.mp4) | [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/send-message-android.mp4) |

### An empty message

[`empty-message.yaml`](../example/native/flows/empty-message.yaml): the server's 422 shows its error in the modal.

| iOS | Android |
|---|---|
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/empty-message-ios.png" width="250" alt="The error in the modal on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/empty-message-android.png" width="250" alt="The error in the modal on Android"> |
| [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/empty-message-ios.mp4) | [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/empty-message-android.mp4) |

### The tabs

[`tabs.yaml`](../example/native/flows/tabs.yaml): the native tabs open the top-level pages.

| iOS | Android |
|---|---|
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/tabs-ios.png" width="250" alt="The About tab on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/tabs-android.png" width="250" alt="The About tab on Android"> |
| [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/tabs-ios.mp4) | [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/tabs-android.mp4) |

### Signing in

[`otp-sign-in.yaml`](../example/native/flows/otp-sign-in.yaml): on the Account tab, the code from the email in Void's
inbox signs in, and "Sign out" in the native menu signs out, once a native alert has asked.

| iOS | Android |
|---|---|
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/otp-sign-in-ios.png" width="250" alt="The account tab, signed in, on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/otp-sign-in-android.png" width="250" alt="The account tab, signed in, on Android"> |
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/sign-out-alert-ios.png" width="250" alt="The sign-out alert on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/sign-out-alert-android.png" width="250" alt="The sign-out alert on Android"> |
| [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/otp-sign-in-ios.mp4) | [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/otp-sign-in-android.mp4) |

### Searching the messages

[`search-messages.yaml`](../example/native/flows/search-messages.yaml): the native search bar filters the list on the
page.

| iOS | Android |
|---|---|
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/search-messages-ios.png" width="250" alt="The messages filtered from the native search bar on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/search-messages-android.png" width="250" alt="The messages filtered from the native search bar on Android"> |
| [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/search-messages-ios.mp4) | [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/search-messages-android.mp4) |

### About: share, rate, appearance

[`about.yaml`](../example/native/flows/about.yaml): the native share button opens the system's share sheet, "Rate
this app" the App Store's prompt (an app from Google Play only, on Android), and the dark appearance turns the app's
own bars dark with the page.

| iOS | Android |
|---|---|
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/share-ios.png" width="250" alt="The share sheet on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/share-android.png" width="250" alt="The share sheet on Android"> |
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/review-prompt-ios.png" width="250" alt="The review prompt on iOS"> | |
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/theme-dark-ios.png" width="250" alt="The app dark on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/theme-dark-android.png" width="250" alt="The app dark on Android"> |
| [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/about-ios.mp4) | [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/about-android.mp4) |
