import { getCookie, setCookie } from "hono/cookie";
import { defineMiddleware } from "void";
import { getBookmark, setSession } from "void/db";

// D1 can answer reads from a replica near the request (database.readReplication in void.config.ts), and a replica
// can lag behind the write a form just made. So every request carries a bookmark of the data it has seen, in a
// cookie, which Turbo sends with every visit, frame and form: D1 answers from a replica only once it has caught up to
// it. A form that redirects shows its own message on the next page. Void's recipe, from its D1 guide.
export default defineMiddleware(async (c, next) => {
  const incoming = getCookie(c, "db-bookmark");
  setSession(incoming === undefined ? "first-unconstrained" : { bookmark: incoming });
  await next();
  const bookmark = getBookmark();
  if (bookmark) {
    setCookie(c, "db-bookmark", bookmark, {
      httpOnly: true,
      secure: new URL(c.req.url).protocol === "https:",
      sameSite: "Lax",
      path: "/",
    });
  }
  // A cached page could be older than the bookmark: none is kept.
  c.header("Cache-Control", "private, no-store");
});
