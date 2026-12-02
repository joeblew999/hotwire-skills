import { integer, sqliteTable, text } from "void/schema-d1";

// The example's data: the messages, in D1. `vp exec void db generate` writes a migration in db/migrations/ from a
// change here; each dev server applies it to its own data when it starts, and deploying applies it to Cloudflare's.
export const messages = sqliteTable("messages", {
  id: text("id").primaryKey(),
  body: text("body").notNull(),
  at: integer("at").notNull(),
  userId: text("user_id"),
  author: text("author"),
});
