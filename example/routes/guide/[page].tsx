import { defineHandler } from "void";
import { guideResponse } from "../../src/components/guide.tsx";
import { notFound } from "../../src/components/not-found.tsx";
import { isGuidePage } from "../../src/guide.ts";

// GET /guide/:page: one page of the guide, <page>.md (src/guide.ts).
export const GET = defineHandler((c) => {
  // Always there: the file is [page].
  const page = c.req.param("page") ?? "";
  return isGuidePage(page) ? guideResponse(c, page) : notFound(c);
});
