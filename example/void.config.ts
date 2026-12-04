import { defineConfig } from "void/config";

// Node's own, said here: this file is checked with the app's types, which have none of Node's, and Void loads it
// in a way that gives `node:process` no default export.
declare const process: { env: Record<string, string | undefined> };

// The deployer's own, read from the shell when a command runs (`vp run deploy`, `vp exec void email status`):
// HOTWIRE_HOST, the name the app is at, on a Cloudflare zone of the account (without it: the Worker's workers.dev
// address), and HOTWIRE_EMAIL_FROM, who its email is from (docs/deploying.md). An app with one deployment writes
// them here in place of the variables.
const host = process.env.HOTWIRE_HOST;
const from = process.env.HOTWIRE_EMAIL_FROM ?? "Hotwire on Void <noreply@mail.example.com>";

export default defineConfig({
  // D1 answers reads from a replica near each request; the bookmark cookie (middleware/01.bookmark.ts) keeps a page
  // from showing data older than what it has already seen.
  database: { readReplication: true },
  // The sender of the app's email (src/email.ts). A dev server puts it on what Void's inbox catches; deploying to your
  // own Cloudflare account, it must be an address on a domain the account can send from, and the first deploy sets up
  // sending for it (docs/deploying.md). mail.example.com stands for yours.
  email: { from },
  // A Custom Domain: Cloudflare makes its DNS record and certificate. Void changes a deployed Worker's routes only
  // with its other addresses said beside them: the workers.dev one and the versions' preview URLs stay on.
  cloudflare: host
    ? { routes: [{ pattern: host, custom_domain: true }], workers_dev: true, preview_urls: true }
    : undefined,
  worker: {
    compatibility_date: "2026-02-24",
  },
});
