import type { Context } from "hono";
import { getBookmark } from "void/db";

// Where a page came from: the Cloudflare data center that answered (request.cf; a dev server's runtime reports the
// one nearest to it, and the tests', none: "local"), and the D1 bookmark of the data it shows (middleware/01.bookmark.ts). The layout renders it on every page,
// and a form's stream answer replaces it, so it always shows the data the page was made from.
export function Edge(props: { c: Context }) {
  // Cloudflare adds `cf` to the request; the DOM's Request type has no such field.
  const request: Request & { cf?: { colo?: unknown } } = props.c.req.raw;
  const colo = typeof request.cf?.colo === "string" ? request.cf.colo : "local";
  return (
    <footer id="edge" class="footer footer-center text-xs text-base-content/60">
      {/* A footer lays out each child as a grid: the line goes in an <aside>, as daisyUI's own footers do. */}
      <aside>
        <p>
          Served from <span class="badge badge-ghost badge-sm">{colo}</span> at D1 bookmark{" "}
          <code>{getBookmark() ?? "none"}</code>
        </p>
      </aside>
    </footer>
  );
}
