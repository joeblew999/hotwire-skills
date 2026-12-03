import { defineHandler } from "void";
import { Layout } from "../src/components/layout.tsx";
import { countMessages } from "../src/messages.ts";
import { frameRequest } from "../src/turbo.tsx";

// GET /stats: a frame's own page, answered with just the frame when the frame asked, a whole page otherwise.
export const GET = defineHandler(async (c) => {
  const stats = <Stats count={await countMessages()} />;
  if (frameRequest(c) === "stats") {
    return c.html(stats);
  }
  return c.html(
    <Layout c={c} title="Stats">
      {stats}
    </Layout>,
  );
});

function Stats({ count }: { count: number }) {
  return (
    <turbo-frame id="stats">
      <div class="stats w-full bg-base-100 shadow-sm">
        <div class="stat">
          <div class="stat-title">Messages</div>
          <div class="stat-value">{count}</div>
          <div class="stat-desc">
            <a href="/stats" class="link">
              Reload in the frame
            </a>
          </div>
        </div>
      </div>
    </turbo-frame>
  );
}
