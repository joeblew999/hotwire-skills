import { defineHandler } from "void";
import { getUser } from "void/auth";
import { AuthPanel } from "../src/components/account.tsx";
import { Layout } from "../src/components/layout.tsx";
import { isNative, refreshOrRedirect } from "../src/turbo.tsx";

// GET /login: signing in on a page of its own, which the phone apps show as a modal (docs/sign-in.md). Signed in
// already, the account instead.
export const GET = defineHandler((c) => {
  if (getUser()) {
    return refreshOrRedirect(c, "/account");
  }
  const redirectTo = isNative(c) ? "/refresh_historical_location" : "/";
  return c.html(
    <Layout c={c} title="Sign in">
      <AuthPanel step="email" redirectTo={redirectTo} resetHref="/login" standalone />
    </Layout>,
  );
});
