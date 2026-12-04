# Deploying

The app runs on Cloudflare Workers, in your own Cloudflare account.

```sh
vp run deploy --platform cloudflare
```

The first time, Void asks you to sign in to Cloudflare in the browser, and to pick an account if you have more
than one. Then it:

1. builds the Worker and the browser bundle,
2. creates the resources your code uses, which it finds from your imports: D1 for `void/db`, with read replicas
   as `void.config.ts` asks, a Durable Object for the `void/live` stream, KV for `void/kv`, the session secret
   (`BETTER_AUTH_SECRET`) for `void/auth`, and email sending for `void/email` (below),
3. applies the database migrations in `db/migrations/`, the auth tables' included,
4. uploads and deploys, and prints the URL (`https://<name>.<your-subdomain>.workers.dev`; for a name of your own,
   [below](#your-own-domain)).

Later deploys are `vp run deploy`. The Worker's name comes from `"name"` in `package.json`.

Void writes the resource ids to `void.lock.json`. **Commit it**, so the next deploy, from your machine or from
CI, reuses the same resources instead of creating new ones. (This repository ignores the example's lock file,
because the example is copied by others.)

Give the first requests a few seconds. Right after the first deploy, the example answered a request or two
with errors before settling.

## Secrets and settings

Declare environment variables in `env.ts`, put local values in `.env`, and set production secrets with
`vp exec void secret put NAME`. See https://void.cloud/guide/env-vars.

## Your own domain

The app's address and the sender of its email are the deployer's own, so `void.config.ts` reads them from the shell
when a command runs:

```sh
HOTWIRE_HOST=app.acme.com HOTWIRE_EMAIL_FROM="Acme <noreply@app.acme.com>" vp run deploy --platform cloudflare
```

`HOTWIRE_HOST` is a name on a Cloudflare zone of the account. It becomes a Custom Domain of the Worker
(`cloudflare.routes`): Cloudflare makes its DNS record and its certificate, and the example answered there within a
minute, after one `522`. The `workers.dev` address stays on beside it; without `HOTWIRE_HOST` it is the only one.
The same two variables go with every later command that reads the config (`vp exec void email status`). An app with
one deployment writes both values into `void.config.ts` in place of the variables.

Void changes a deployed Worker's routes only when the config also says whether the `workers.dev` address and the
versions' preview URLs are on (`workers_dev`, `preview_urls`); with routes alone it stops, and uploads nothing:
"the existing Worker has dashboard-managed routes or visibility that Void cannot safely republish".

A passkey belongs to the name the page is at ([Signing in](sign-in.md#passkeys)): one made at the `workers.dev`
address does not sign in at the domain.

Void has no named environments on your own Cloudflare account: a preview beside production is a second Worker,
with a config and a lock file of its own.

This repository's own deployment is `vp run deploy` at its root ([`tasks/deploy.ts`](../tasks/deploy.ts)): this
command, with its two names.

## Email, from your own domain

An account is made by a code sent to its address ([Signing in](sign-in.md#the-code-first-then-a-passkey)), so a
deployed app needs email that arrives. On your own Cloudflare account it is sent from `HOTWIRE_EMAIL_FROM`
(`email.from` in `void.config.ts`), an address on a zone of the account; `mail.example.com` stands for it until you
name yours. Use a subdomain, the app's own name or one beside it: the mail of the domain itself is then left as it
is.

```sh
HOTWIRE_EMAIL_FROM="…" vp exec void email status --platform cloudflare   # what is set up, and what setup would change
HOTWIRE_EMAIL_FROM="…" vp exec void email setup --platform cloudflare    # once, in a terminal: it asks first
```

Setup turns on Cloudflare's Email Sending for that subdomain: MX, SPF and DKIM records on `cf-bounce.<subdomain>`
and a DMARC record on `_dmarc.<subdomain>`, and nothing on the domain itself. It needs a terminal to ask in, and
sending to anyone's address needs Workers Paid
([Void's email domains guide](https://void.cloud/guide/email/domains)). Then deploy with `--require-email`, which
refuses to deploy an app whose email is not set up.

Without that the app deploys without email: the form says the code is on its way, none comes (the Worker's log
says why, `vp exec void project logs`), and no one can make an account.

Deployed, Void limits auth requests per client IP with Better Auth's defaults, such as 3 email codes and 3 tries
a minute ([Void's auth guide](https://void.cloud/guide/auth)). Only Better Auth's routes under `/api/auth` count, so
the example's sign-in forms call those ([Signing in](sign-in.md#the-email-code)). Each Worker instance keeps its
own count.

## Checking the deployed app

A deployed app is no dev server, so its address is given: `HOTWIRE_URL`, to the flows and to the tasks that build
the phone apps.

```sh
HOTWIRE_URL=https://<your app> vp run flows:web guide   # a flow that signs no one in, in a browser
HOTWIRE_URL=https://<your app> vp run ios               # the iOS app, built for that address
```

No pass is kept. A flow that signs in is refused there (`otp-sign-in`, `passkey`, and each one that sends a
message): it reads the code in a dev server's inbox, and a deployed app sends it as real email, which a flow has no mailbox for, to an address no one
has ([Testing](testing.md#the-deployed-app)). So sign in there yourself, with an address of your own: the code that
arrives is the check of the email, and "Add passkey" after it the check of the passkey.

In the phone apps a passkey needs the domain to name the app ([Signing in](sign-in.md#passkeys)), with the files
in `routes/.well-known/`:

- **iOS.** The entitlement takes the domain from the address the app is built with, and for any name that is not
  on your Mac it has no `?mode=developer`: Apple's servers read the domain's file. On a simulator the build is
  signed by no one, so the placeholder team on both sides (`XXXXXXXXXX`) passes. For a phone, set yours:
  `vp exec void secret put APPLE_TEAM_ID`, and build the app signed by that team.
- **Android.** `vp run android` for an address that is not on your Mac takes the example's test keeper off, and
  Google Password Manager keeps the passkeys. It needs `vp exec void secret put ANDROID_SHA256_FINGERPRINT`, the
  SHA-256 of the certificate that signs the build (`keytool -list -v -keystore ~/.android/debug.keystore` for a
  debug build), which the domain's file then names, and a Google account on the device: without one Android
  offers only "Create passkey on another device?". This has not run to a pass from the example yet.

## Taking a deployment down

Void has no command for this. Use `cf`, Cloudflare's CLI, which is installed with Void:

```sh
vp exec cf workers delete <name> --force
vp exec cf d1 delete <database-id>    # the id is in void.lock.json
```

Deleting the Worker also deletes the Durable Objects it defines, and with them the live stream.

## Before you deploy a public app

The example takes a message from a signed-in person only
([Signing in](sign-in.md#a-page-for-a-signed-in-person)), and an account takes an address that gets the code. A
form that writes for anyone is another matter: every message is a D1 write, and D1's free-tier write limit is
shared by the whole Cloudflare account, so an open form can use it up for your other apps too. Give a form of your
own the same guard, or a rate limit, before you deploy it for real. Scanners find a new name fast: within minutes
of its certificate, the example's was asked for `/.ssh/id_rsa` and `/wp-admin/`.
