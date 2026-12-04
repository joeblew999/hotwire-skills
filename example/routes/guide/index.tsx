import { defineHandler } from "void";
import { guideResponse } from "../../src/components/guide.tsx";
import { guide } from "../../src/guide.ts";

// GET /guide: the guide's first page, which lists the others (src/guide.ts).
export const GET = defineHandler((c) => guideResponse(c, guide.first));
