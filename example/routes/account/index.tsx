import { defineHandler } from "void";
import { getUser } from "void/auth";
import { AccountSignedIn, AuthPanel } from "../../src/components/account.tsx";
import { Layout } from "../../src/components/layout.tsx";
import { listPasskeys } from "../../src/passkeys.tsx";

// GET /account: the account and its passkeys, or, signed out, signing in (docs/sign-in.md). An app without sign-in
// takes out this folder, routes/login.tsx, and src/'s sign-in.ts, passkeys.tsx and components/account.tsx.
export const GET = defineHandler(async (c) => {
  const user = getUser();
  if (!user) {
    return c.html(
      <Layout c={c} title="Account">
        <AuthPanel step="email" redirectTo="/account" resetHref="/account" />
      </Layout>,
    );
  }
  return c.html(
    <Layout c={c} title="Account">
      <AccountSignedIn user={user} passkeys={await listPasskeys(c)} />
    </Layout>,
  );
});
