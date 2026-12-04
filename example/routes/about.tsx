import { defineHandler } from "void";
import { Layout } from "../src/components/layout.tsx";
import { chosenTheme } from "../src/theme.ts";
import type { Theme } from "../src/theme.ts";

// GET /about: a plain page, and the appearance's form (routes/theme.ts answers it).
export const GET = defineHandler((c) =>
  c.html(
    <Layout c={c} title="About">
      <About theme={chosenTheme(c)} />
    </Layout>,
  ),
);

const themes = [
  { value: "", label: "System", now: "Following the device." },
  { value: "light", label: "Light", now: "Light, chosen here." },
  { value: "dark", label: "Dark", now: "Dark, chosen here." },
] as const;

function About({ theme }: { theme: Theme | null }) {
  const now = themes.find((option) => option.value === (theme ?? ""));
  return (
    <>
      <article class="bg-base-100 rounded-box space-y-3 p-6 shadow-sm">
        {/* In the phone apps, a native share button in the top bar for this page (bridge component "share"). */}
        <div data-controller="bridge--share"></div>
        <h1 class="text-2xl font-bold">About</h1>
        <p>
          Pages are HTML from the server. Turbo Drive turned the link you followed into a fetch, so
          the script stayed loaded.
        </p>
        <p>
          How each part of this app is built, page by page:{" "}
          <a href="/guide" class="link">
            Read the guide
          </a>
        </p>
        <p>
          <a href="/" class="link">
            Back to the messages
          </a>
        </p>
        {/* Only in the phone apps, which ask the App Store or Google Play (bridge component "review-prompt"). */}
        <button
          type="button"
          class="btn btn-sm"
          data-controller="bridge--review-prompt"
          data-action="bridge--review-prompt#prompt"
        >
          Rate this app
        </button>
      </article>
      {/* The pages' theme, and the phone apps' own (the layout): a cookie, so each page has it from the server. */}
      <section class="card bg-base-100 shadow-sm">
        <div class="card-body">
          <h2 class="card-title text-lg">Appearance</h2>
          <p class="text-base-content/70 text-sm">{now?.now}</p>
          <form action="/theme" method="post" class="join">
            {themes.map((option) => (
              <button
                type="submit"
                name="theme"
                value={option.value}
                class={`btn btn-sm join-item ${option === now ? "btn-active" : ""}`}
                aria-pressed={option === now ? "true" : "false"}
              >
                {option.label}
              </button>
            ))}
          </form>
        </div>
      </section>
    </>
  );
}
