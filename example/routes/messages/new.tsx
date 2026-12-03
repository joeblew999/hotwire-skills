import { defineHandler } from "void";
import { Layout } from "../../src/components/layout.tsx";
import { NewMessage } from "../../src/components/messages.tsx";

// GET /messages/new: the form on a page of its own, which the phone apps show as a modal.
export const GET = defineHandler((c) =>
  c.html(
    <Layout c={c} title="New message">
      <NewMessage />
    </Layout>,
  ),
);
