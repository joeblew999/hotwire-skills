import type { Context } from "hono";
import { getCookie } from "hono/cookie";

// The appearance chosen on the About page, light or dark, in a cookie that POST /theme sets; without one, the
// device's. The layout gives it to daisyUI (data-theme) and to the phone apps (the "theme" bridge component).
export const themes = ["light", "dark"] as const;
export type Theme = (typeof themes)[number];

export function chosenTheme(c: Context): Theme | null {
  const theme = getCookie(c, "theme");
  return themes.find((name) => name === theme) ?? null;
}
