# Deploying

The app runs on Cloudflare Workers, in your own Cloudflare account.

```sh
npx void deploy --platform cloudflare
```

The first time, Void asks you to sign in to Cloudflare in the browser, and to pick an account if you have more
than one. Then it:

1. builds the Worker and the browser bundle,
2. creates the resources your code uses, which it finds from your imports: KV for `void/kv`, a Durable Object
   for the `void/live` stream, D1 for `void/db`,
3. applies database migrations,
4. uploads and deploys, and prints the URL (`https://<name>.<your-subdomain>.workers.dev`).

Later deploys are `npx void deploy`. The Worker's name comes from `"name"` in `package.json`.

Void writes the resource ids to `void.lock.json`. **Commit it**, so the next deploy, from your machine or from
CI, reuses the same resources instead of creating new ones. (This repository ignores the example's lock file,
because the example is copied by others.)

Give the first requests a few seconds. Right after the first deploy, the example answered a request or two
with errors before settling.

## Secrets and settings

Declare environment variables in `env.ts`, put local values in `.env`, and set production secrets with
`npx void secret put NAME`. See https://void.cloud/guide/env-vars.

## Taking a deployment down

Void has no command for this. Use `cf`, Cloudflare's CLI, which is installed with Void:

```sh
npx cf workers delete <name> --force
npx cf kv namespaces delete <kv-id> --force    # the id is in void.lock.json
```

Deleting the Worker also deletes the Durable Objects it defines, and with them the live stream.

## Before you deploy a public app

The example lets anyone post without signing in, and every message is a KV write. KV's free-tier write
limit is shared by the whole Cloudflare account, so an open form can use it up for your other apps too. Add
sign-in ([Void's auth guide](https://void.cloud/guide/auth)), or a rate limit, before you deploy a form for real.
Keep real data in D1 (`void/db`) rather than KV.
