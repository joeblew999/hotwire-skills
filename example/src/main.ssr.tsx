import { defineRender } from "void";
import { app } from "./app.tsx";

// Void sends every request that no file in routes/ or public/ answers here, with the tags for
// the browser's bundle. The app is one Hono router: pages, forms, frames and streams.
export default defineRender((c, tags) => app.fetch(c.req.raw, { ...c.env, tags }, c.executionCtx));
