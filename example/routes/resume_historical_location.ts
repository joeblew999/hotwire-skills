import { defineHandler } from "void";

// GET /resume_historical_location: one of Hotwire Native's three historical locations (refreshOrRedirect in
// src/turbo.tsx). The answer is HTML, and not empty, because Turbo follows a form's redirect only to an HTML page.
export const GET = defineHandler(() => "Staying put…");
