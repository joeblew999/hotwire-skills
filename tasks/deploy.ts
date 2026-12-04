// This repository's own deployment of the example: the app at hotwire.ubuntusoftware.net, on the Cloudflare account
// that has that zone, its email from the same name.
//   vp run deploy
// It is the example's own deploy (`vp run deploy --platform cloudflare` in example/, docs/deploying.md) with the two
// names that example/void.config.ts reads from the shell. A copy of the example has neither, and deploys to its own
// workers.dev address. --require-email: never a deploy without the email that making an account needs.
import { join } from "node:path";
import { fail, root, run } from "./lib.ts";

const host = "hotwire.ubuntusoftware.net";
process.env.HOTWIRE_HOST = host;
process.env.HOTWIRE_EMAIL_FROM = `Hotwire on Void <noreply@${host}>`;

await run(
  "vp",
  ["run", "deploy", "--platform", "cloudflare", "--require-email"],
  join(root, "example"),
).catch((error: unknown) => fail(error instanceof Error ? error.message : String(error)));
console.log(`Deployed: https://${host}`);
