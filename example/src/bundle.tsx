import type { Context } from "hono";
import type { CloudEnv } from "void";

// The browser bundle's tags for a page's <head>. Void hands its own only to src/main.ssr.tsx, which renders what no
// route answers, and the pages are files in routes/. So the layout makes them, as Void does: on a dev server, Vite's
// client and the entry as it is; built, what Vite's manifest lists for the entry (.vite/manifest.json, among the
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

export async function BundleTags({ c }: { c: Context<CloudEnv> }) {
  if (import.meta.env.DEV) {
    return (
      <>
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
