import { defineRender } from "void";
import { notFound } from "./components/not-found.tsx";

// Void's own renderer, for what no file in routes/ or public/ answers: the "not found" page. Each page is a file in
// routes/; this file and src/main.client.ts beside it are what make Void build the browser's bundle.
export default defineRender((c) => notFound(c));
