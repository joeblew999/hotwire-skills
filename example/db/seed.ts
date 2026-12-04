import { defineSeed } from "void/seed";
import type { messages } from "./schema.ts";

// The messages the data starts with. Void's own `void db seed` runs this file, after emptying the local database
// and applying the migrations: `vp run seed` for a dev server's data, `vp run setup` for a new checkout's, and each
// test run for its own, as its server starts (tasks/lib.ts, seedData). It signs no one in: an account is made by an
// email code (docs/sign-in.md).
const samples = [
  [
    "Ada",
    "The server sends this page as HTML. Turbo Drive follows its links without loading it all again.",
  ],
  ["Grace", "Send a message. It appears in place, as a Turbo Stream, and the form empties."],
  ["Ada", "Open this page in a second window. A message sent in one arrives in the other, live."],
  ["Grace", "The same pages run in the iOS and Android apps, under their own bars and tabs."],
];

/** The rows: a minute apart, the last one a minute before `now`, as the page lists the newest first. */
export function seedMessages(now: number): Array<typeof messages.$inferInsert> {
  return samples.map(([author, body], index) => ({
    id: `seed-${index + 1}`,
    body,
    at: now - (samples.length - index) * 60_000,
    userId: null,
    author,
  }));
}

export default defineSeed<{ messages: typeof messages }>(async ({ db, schema }) => {
  await db.insert(schema.messages).values(seedMessages(Date.now()));
});
