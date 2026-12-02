import { defineLiveStream } from "void/live";

// One live stream for the app: a page subscribes to topics, the server publishes Turbo Stream HTML
// to them (see turbo.tsx's broadcast). Anyone may read the public "messages" topic; a user's private
// "user:<id>" topic is allowed only when the connection belongs to that user; every other topic is refused.
export const live = defineLiveStream({
  id: "app",
  allowAnonymousControl: true,
  onSubscribe(ctx) {
    if (ctx.topic === "messages") {
      return;
    }
    const userTopic = /^user:(.+)$/.exec(ctx.topic);
    if (userTopic && ctx.owner === `user:${userTopic[1]}`) {
      return;
    }
    return new Response("Forbidden", { status: 403 });
  },
});
