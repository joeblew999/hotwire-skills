import type { Context } from "hono";

// A cookie of the app's own, which the browser sends back over the scheme it came by: https in dev and deployed.
export const cookieOptions = (c: Context) =>
  ({
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Lax",
    path: "/",
  }) as const;
