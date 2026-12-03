import type { Context } from "hono";
import type { CloudEnv } from "void";
import { Layout } from "./layout.tsx";

// The page for an address nothing answers (src/main.ssr.tsx), or whose record is gone.
export const notFound = (c: Context<CloudEnv>) =>
  c.html(
    <Layout c={c} title="Not found">
      <div role="alert" class="alert alert-warning">
        That page does not exist.{" "}
        <a href="/" class="link">
          Go to the messages
        </a>
      </div>
    </Layout>,
    404,
  );
