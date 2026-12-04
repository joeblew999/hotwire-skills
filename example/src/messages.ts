import { messages } from "@schema";
import { db, desc, eq } from "void/db";

// The example's data: messages, rows in D1 (db/schema.ts).
export type Message = typeof messages.$inferSelect;

// Who wrote a message. Its author shows on the public page, so only a name the user has, never their email address:
// someone who signed in with a code alone has none, and their messages show no author.
export type MessageAuthor = {
  id: string;
  name?: string | null;
};

// The newest 50, newest first: a page never grows with the data, which every flow run adds to.
export function listMessages(): Promise<Array<Message>> {
  return db.select().from(messages).orderBy(desc(messages.at)).limit(50);
}

export function countMessages(): Promise<number> {
  return db.$count(messages);
}

/** A deleted account's messages stay on the page, without what said whose they were (auth.ts). */
export async function forgetAuthor(userId: string): Promise<void> {
  await db.update(messages).set({ userId: null, author: null }).where(eq(messages.userId, userId));
}

export async function createMessage(body: string, user?: MessageAuthor | null): Promise<Message> {
  const author = user?.name?.trim() || null;
  const message: Message = {
    id: crypto.randomUUID(),
    body,
    at: Date.now(),
    userId: user?.id ?? null,
    author,
  };
  await db.insert(messages).values(message);
  return message;
}
