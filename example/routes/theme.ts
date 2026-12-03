import { deleteCookie, setCookie } from "hono/cookie";
import { defineHandler } from "void";
import { cookieOptions } from "../src/cookies.ts";
import { themes } from "../src/theme.ts";

// POST /theme: the About page's appearance, light or dark, or anything else for the device's. Back to the page,
// which has it now.
export const POST = defineHandler(async (c) => {
  const form = await c.req.formData();
  const theme = themes.find((name) => name === form.get("theme"));
  if (theme) {
    setCookie(c, "theme", theme, { ...cookieOptions(c), maxAge: 60 * 60 * 24 * 400 });
  } else {
    deleteCookie(c, "theme", { path: "/" });
  }
  return c.redirect("/about", 303);
});
