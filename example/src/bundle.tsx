import type { Context } from "hono";
import type { CloudEnv } from "void";

// The browser bundle's tags for a page's <head>. Void hands its own only to src/main.ssr.tsx, which renders what no
// route answers, and the pages are files in routes/. So the layout makes them, as Void does: on a dev server, Vite's
// client, the entry as it is and its CSS (DevStyles); built, what Vite's manifest lists for the entry (.vite/manifest.json, among the
// static files: https://vite.dev/guide/backend-integration). Each is tracked: Turbo reloads the whole page when one
// changes, which is what a deploy does.
const entry = "src/main.client.ts";

export type Manifest = Record<
  string,
  { file: string; css?: Array<string>; imports?: Array<string> }
>;

/** The built files a page loads: the entry's script, the CSS of all it imports, and those chunks, to preload. */
export function bundleFiles(manifest: Manifest) {
  const main = manifest[entry];
  if (!main) {
    throw new Error(`Vite's manifest has no ${entry}: the pages would load no script and no CSS.`);
  }
  const chunks = new Set<string>();
  const pending = [entry];
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    if (!chunks.has(id)) {
      chunks.add(id);
      pending.push(...(manifest[id]?.imports ?? []));
    }
  }
  const css = new Set<string>();
  const preloads = new Set<string>();
  for (const id of chunks) {
    for (const file of manifest[id]?.css ?? []) {
      css.add(file);
    }
    if (id !== entry && manifest[id]) {
      preloads.add(manifest[id].file);
    }
  }
  return { script: main.file, css: [...css], preloads: [...preloads] };
}

// A build has one manifest: read once, by the first page.
let built: ReturnType<typeof bundleFiles> | undefined;
async function builtFiles(c: Context<CloudEnv>) {
  if (!built) {
    const response = await c.env.ASSETS.fetch(
      new Request(new URL("/.vite/manifest.json", c.req.url)),
    );
    if (!response.ok) {
      throw new Error(`Vite's manifest is not among the static files (${response.status}).`);
    }
    built = bundleFiles(await response.json<Manifest>());
  }
  return built;
}

// On a dev server Vite gives a page its CSS from the entry's script, which a browser runs after it has drawn the
// page once: bare, for a moment. So the page carries the CSS itself, in the <style> that Vite's client would make
// for it (data-vite-dev-id, the CSS file's path): the client finds it there, takes it as its own, and hot updates
// change it (https://vite.dev/guide/ssr: "collect existing style elements that may have been inserted during SSR").
async function DevStyles() {
  const { default: css } = await import("./app.css?inline");
  const id = decodeURIComponent(new URL("./app.css", import.meta.url).pathname);
  return <style data-vite-dev-id={id} dangerouslySetInnerHTML={{ __html: css }}></style>;
}

export async function BundleTags({ c }: { c: Context<CloudEnv> }) {
  if (import.meta.env.DEV) {
    return (
      <>
        <DevStyles />
        <script type="module" src="/@vite/client" data-turbo-track="reload"></script>
        <script type="module" src={`/${entry}`} data-turbo-track="reload"></script>
      </>
    );
  }
  const files = await builtFiles(c);
  return (
    <>
      {files.css.map((file) => (
        <link rel="stylesheet" href={`/${file}`} data-turbo-track="reload" />
      ))}
      {files.preloads.map((file) => (
        <link rel="modulepreload" href={`/${file}`} data-turbo-track="reload" />
      ))}
      <script type="module" src={`/${files.script}`} data-turbo-track="reload"></script>
    </>
  );
}
