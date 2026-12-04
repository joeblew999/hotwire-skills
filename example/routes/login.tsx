import { defineHandler } from "void";
import { getUser } from "void/auth";
import { AuthPanel } from "../src/components/account.tsx";
import { Layout } from "../src/components/layout.tsx";
import { safeRedirect } from "../src/sign-in.ts";
import { isNative } from "../src/turbo.tsx";

// GET /login: signing in on a page of its own, which the phone apps show as a modal (docs/sign-in.md). A page that
// needs a signed-in person sends its visitor here with its own address (`?redirect=`, src/sign-in.ts), and signing
// in goes back to it: a path on this site only. Signed in already, that page at once, or the account.
export const GET = defineHandler((c) => {
  const asked = c.req.query("redirect");
  const back = safeRedirect(c, asked, "/");
  const user = getUser();
  if (user) {
    if (!isNative(c)) {
      return c.redirect(asked ? back : "/account", 303);
    }
    // In a phone app: a tab that loaded its page before its person signed in on another tab still offers signing
    // in, and opens this modal. A redirect is no answer there: a modal's first page is loaded by a web view of its
    // own, which follows it to a historical location, a page without Turbo ("Turbo is not present"). So the page
    // says who is signed in, and its link is a visit that Turbo asks the app about: the app closes the modal and
    // loads the page under it again.
    return c.html(
      <Layout c={c} title="Sign in">
        <section class="card bg-base-100 shadow-sm">
          <div class="card-body">
            <h1 class="card-title">Signed in</h1>
            <p>
              You are signed in as <strong>{user.email}</strong>.
            </p>
            <a href="/refresh_historical_location" class="btn btn-primary">
              Continue
            </a>
          </div>
        </section>
      </Layout>,
    );
  }
  return c.html(
    <Layout c={c} title="Sign in">
      <AuthPanel
        step="email"
        redirectTo={isNative(c) ? "/refresh_historical_location" : back}
        resetHref={asked ? `/login?redirect=${encodeURIComponent(back)}` : "/login"}
        standalone
      />
    </Layout>,
  );
});
