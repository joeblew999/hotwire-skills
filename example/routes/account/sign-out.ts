import { defineHandler } from "void";
import { getAuth } from "void/auth";

// POST /account/sign-out: back to the account page, which offers signing in again.
export const POST = defineHandler(async (c) => {
  await getAuth(c).api.signOut({ headers: c.req.raw.headers });
  return c.redirect("/account", 303);
});
