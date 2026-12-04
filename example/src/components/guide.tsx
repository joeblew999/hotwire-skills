import type { Context } from "hono";
import { raw } from "hono/html";
import type { CloudEnv } from "void";
import { guide, guideOnGitHub, guidePage } from "../guide.ts";
import type { GuidePage } from "../guide.ts";
import { Layout } from "./layout.tsx";
import { notFound } from "./not-found.tsx";

// A page of the guide, in the app's layout (routes/guide/). Tailwind's typography plugin styles what markdown makes
// (`prose`, src/app.css); a wide table or a long line of code scrolls by itself, not the page.
export async function guideResponse(c: Context<CloudEnv>, page: string) {
  let found: GuidePage | null;
  try {
    found = await guidePage(page);
  } catch {
    // GitHub did not answer: say where the guide is.
    return c.html(
      <Layout c={c} title="The guide">
        <div role="alert" class="alert alert-warning">
          <span>
            The guide could not be read just now.{" "}
            <a href={guideOnGitHub} class="link">
              Read it on GitHub
            </a>
          </span>
        </div>
      </Layout>,
      502,
    );
  }
  if (!found) {
    return notFound(c);
  }
  return c.html(
    <Layout c={c} title={found.title}>
      <article class="prose bg-base-100 rounded-box prose-pre:overflow-x-auto prose-table:block prose-table:overflow-x-auto max-w-none p-6 shadow-sm">
        {page === guide.first ? null : (
          <p class="not-prose text-sm">
            <a href="/guide" class="link">
              All of the guide
            </a>
          </p>
        )}
        {raw(found.html)}
      </article>
    </Layout>,
  );
}
