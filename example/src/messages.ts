import { kv } from "void/kv";

// The example's data: messages in Workers KV. A real app keeps rows in D1 (void/db).
export type Message = { id: string; body: string; at: number };

const messages = kv.map<Message>("messages");

// Newest first.
export async function listMessages(): Promise<Array<Message>> {
  const { keys } = await messages.list();
  const all = await Promise.all(keys.map((key) => messages.get(key.name)));
  return all.filter((message) => message !== null).sort((a, b) => b.at - a.at);
}

export async function createMessage(body: string): Promise<Message> {
  const message = { id: crypto.randomUUID(), body, at: Date.now() };
  await messages.put(message.id, message);
  return message;
}
