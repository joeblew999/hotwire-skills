import { defineHandler } from "void";
import { Layout } from "../../src/components/layout.tsx";
import { NewMessage } from "../../src/components/messages.tsx";
import { signedIn } from "../../src/sign-in.ts";

// GET /messages/new: the form on a page of its own, which the phone apps show as a modal. Writing is a signed-in
// person's: signed out, signing in first, and then here.
export const GET = defineHandler((c) => {
  signedIn(c);
  return c.html(
    <Layout c={c} title="New message">
      <NewMessage />
    </Layout>,
  );
});
