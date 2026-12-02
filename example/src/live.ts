import { defineLiveStream } from "void/live";

// One live stream for the app: a page subscribes to topics, the server publishes Turbo Stream HTML
// to them (see turbo.tsx's broadcast). Anyone may read the public "messages" topic; every other topic
// is refused until the app decides who may read it.
export const live = defineLiveStream({
  id: "app",
  allowAnonymousControl: true,
  onSubscribe(ctx) {
    if (ctx.topic === "messages") {
      return;
    }
    return new Response("Forbidden", { status: 403 });
  },
});
