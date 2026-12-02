# What the flows show

Each Maestro flow ([Testing](09-testing.md)) takes a screenshot at the moment it checks, with a `takeScreenshot`
step, and each phone flow is recorded as a video. These are those, from the test runs: the test server with empty
data, in Chromium, on the "Hotwire Test" iPhone simulator and on the `hotwire-test` Android emulator.

They are not in git: they are files of the repository's
[`docs-media` release](https://github.com/joeblew999/hotwire-skills/releases/tag/docs-media), which each publish
replaces, and this page links them there. GitHub shows the screenshots in the page; it plays no video in a page, so
a video opens in the browser. Maestro records no web flow yet, so the web app has screenshots only.

```sh
vp run docs:sync      # every test run, then their screenshots in example/.dev/docs-media/ (needs a Mac)
vp run docs:videos    # every phone flow recorded there too, rendered by Maestro on the Mac
vp run docs:publish   # both, then uploaded to the release, replacing the files of the same names
vp run docs:check     # every file this page links is on the release, and every file there is linked (CI runs it)
```

A new flow or a changed screen: give the flow a `takeScreenshot` where it checks, link the screenshot, and a phone
flow's videos, here (`<shot>-<platform>.png`, `<flow>-<platform>.mp4`), and run `vp run docs:publish`.

## The web app

### Following links

[`turbo-drive.yaml`](../example/tests/turbo-drive.yaml): Turbo Drive follows the links ([Pages](02-pages.md)).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/turbo-drive-web.png" width="540" alt="The About page in Chromium">

### The inline form

[`inline-form.yaml`](../example/tests/inline-form.yaml): the message appears in place, from the form's Turbo
Stream answer ([Forms](03-forms.md)).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/inline-form-web.png" width="540" alt="A message added in place above the list">

### The form on its own page

[`standalone-form.yaml`](../example/tests/standalone-form.yaml): the form redirects to the messages, and the footer
shows the D1 bookmark the page was read at ([Forms](03-forms.md#seeing-your-own-message)). The test runs' data
center is Cloudflare's local placeholder, DFW.

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/standalone-form-web.png" width="540" alt="The footer with the data center and the D1 bookmark">

### Live updates

[`live-updates.yaml`](../example/tests/live-updates.yaml): a message from another browser reaches the open page,
once ([Live updates](05-live-updates.md)).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/live-updates-web.png" width="540" alt="A broadcast message at the top of the list">

### The stats frame

[`stats-frame.yaml`](../example/tests/stats-frame.yaml): the lazy frame loads when it comes into view
([Frames](04-frames.md)).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/stats-frame-web.png" width="540" alt="The stats frame with its count">

### Signing in

[`otp-sign-in.yaml`](../example/tests/otp-sign-in.yaml): a wrong code shows Better Auth's error, the code from the
email in Void's inbox signs in, and the messages still arrive live, signed in ([Signing in](12-sign-in.md)).

<img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/otp-sign-in-web.png" width="540" alt="The account page, signed in, with no passkeys yet">

## The phone apps

The same flows on both ([Hotwire Native](08-hotwire-native.md)).

### Sending a message

[`send-message.yaml`](../example/native/flows/send-message.yaml): the native New button opens the form as a modal,
and sending closes it and reloads the list.

| iOS | Android |
|---|---|
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/send-message-modal-ios.png" width="250" alt="The form in a modal on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/send-message-modal-android.png" width="250" alt="The form in a modal on Android"> |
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
inbox signs in, and Sign out signs out.

| iOS | Android |
|---|---|
| <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/otp-sign-in-ios.png" width="250" alt="The account tab, signed in, on iOS"> | <img src="https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/otp-sign-in-android.png" width="250" alt="The account tab, signed in, on Android"> |
| [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/otp-sign-in-ios.mp4) | [Video](https://github.com/joeblew999/hotwire-skills/releases/download/docs-media/otp-sign-in-android.mp4) |
