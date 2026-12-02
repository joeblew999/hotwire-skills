import { defineConfig } from "void/config";

export default defineConfig({
  // D1 answers reads from a replica near each request; the bookmark cookie (middleware/01.bookmark.ts) keeps a page
  // from showing data older than what it has already seen.
  database: { readReplication: true },
  // The sender of the app's email (src/email.ts). A dev server puts it on what Void's inbox catches; deploying to your
  // own Cloudflare account, it must be an address on a domain the account can send from, and the first deploy sets up
  // sending for it (docs/10-deploying.md). mail.example.com stands for yours.
  email: { from: "Hotwire on Void <noreply@mail.example.com>" },
  worker: {
    compatibility_date: "2026-02-24",
  },
});
