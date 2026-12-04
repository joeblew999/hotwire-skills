import { Marked } from "marked";
import { gfmHeadingId } from "marked-gfm-heading-id";

// The guide, on the site: /guide and /guide/<page> (routes/guide/). Its pages are the markdown files of the
// repository this app is from, read where they are published, on GitHub, as its main branch has them. So the site
// shows the guide as it is now, without a deploy, and this app carries no copy of a page. An app with a guide of its
// own changes `guide`; one without takes out this file, components/guide.tsx, routes/guide/ and the links to it
// (components/nav.tsx, routes/about.tsx).
export const guide = {
  /** Where people read it, and where a link to a file that is no page of the guide goes. */
  repository: "https://github.com/joeblew999/hotwire-skills",
  branch: "main",
  folder: "docs",
  /** The page that lists the others: /guide. */
  first: "README",
};

/** The guide's folder as GitHub serves its files. */
const files = `${guide.repository.replace("https://github.com/", "https://raw.githubusercontent.com/")}/${guide.branch}/${guide.folder}`;

/** The guide's folder as GitHub shows it to people. */
export const guideOnGitHub = `${guide.repository}/tree/${guide.branch}/${guide.folder}`;

/** A page's name in an address: /guide/<name> is <name>.md. Nothing that could name another folder. */
export const isGuidePage = (name: string) => /^[a-z0-9-]+$/.test(name);

/** A page's markdown, or null when the guide has no such page. Throws when GitHub does not answer with either.
 * Cloudflare keeps GitHub's answer for five minutes (cf.cacheTtl), so a page is asked for there once in that time. */
async function read(page: string): Promise<string | null> {
  const response = await fetch(`${files}/${page}.md`, {
    cf: { cacheTtl: 300, cacheEverything: true },
  });
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status} for the guide's ${page}.md.`);
  }
  return response.text();
}

/** Where a link in a guide page goes from the site: to another page of the guide here, and to anything else of the
 * repository (the example's files, the skills) on GitHub. A link to another site, or within the page, is as it is. */
export function guideHref(href: string): string {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) {
    return href;
  }
  // The pages link each other as files in one folder: "sign-in.md#passkeys", "../example/auth.ts".
  const url = new URL(href, `https://guide.invalid/${guide.folder}/`);
  const [, folder, file, more] = url.pathname.split("/");
  const page =
    more === undefined && folder === guide.folder ? /^(.+)\.md$/.exec(file ?? "")?.[1] : undefined;
  if (page === guide.first) {
    return `/guide${url.hash}`;
  }
  if (page !== undefined && isGuidePage(page)) {
    return `/guide/${page}${url.hash}`;
  }
  return `${guide.repository}/blob/${guide.branch}${url.pathname}${url.hash}`;
}

export type GuidePage = { title: string; html: string };

/** A page of the guide as HTML: GitHub's markdown (tables, headings with the ids its links name), its links led
 * where they go from here. The HTML is the repository's own, and is put in the page as it is. */
export async function guidePage(page: string): Promise<GuidePage | null> {
  const markdown = await read(page);
  if (markdown === null) {
    return null;
  }
  const marked = new Marked(gfmHeadingId(), {
    walkTokens(token) {
      if (token.type === "link" && typeof token.href === "string") {
        token.href = guideHref(token.href);
      }
    },
  });
  const html = await marked.parse(markdown, { async: true });
  const title = /^#\s+(.+)$/m.exec(markdown)?.[1]?.replaceAll("`", "") ?? "The guide";
  return { title, html };
}
