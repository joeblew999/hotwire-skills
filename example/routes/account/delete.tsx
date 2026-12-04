import { defineHandler } from "void";
import { getUser } from "void/auth";
import { AccountSignedIn, DeleteAccount } from "../../src/components/account.tsx";
import { Layout } from "../../src/components/layout.tsx";
import { listPasskeys } from "../../src/passkeys.tsx";
import { authErrorMessage, authRoute } from "../../src/sign-in.ts";
import { acceptsStream, frameRequest, Stream, streamResponse } from "../../src/turbo.tsx";

// GET /account/delete: asks before the account is deleted, in the account page's own frame when that frame asked.
export const GET = defineHandler(async (c) => {
  const user = getUser();
  if (!user) {
    return c.redirect("/account", 303);
  }
  if (frameRequest(c) === "delete_account") {
    return c.html(<DeleteAccount step="confirm" />);
  }
  return c.html(
    <Layout c={c} title="Delete account">
      <AccountSignedIn
        user={user}
        passkeys={await listPasskeys(c)}
        deleting={{ step: "confirm" }}
      />
    </Layout>,
  );
});

// POST /account/delete: Better Auth deletes the account, with its sessions and its passkeys (auth.ts), and signs
// this browser out: back to the account page, which offers signing in. What Better Auth refuses (a session older
// than a day) is said where the question was.
export const POST = defineHandler(async (c) => {
  const user = getUser();
  if (!user) {
    return c.redirect("/account", 303);
  }
  try {
    await authRoute(c, "/delete-user", {});
  } catch (error) {
    const deleting: Parameters<typeof DeleteAccount>[0] = {
      step: "confirm",
      error: authErrorMessage(error, "Could not delete the account."),
    };
    if (acceptsStream(c)) {
      return streamResponse(
        c,
        <Stream action="replace" target="delete_account">
          <DeleteAccount {...deleting} />
        </Stream>,
        422,
      );
    }
    return c.html(
      <Layout c={c} title="Delete account">
        <AccountSignedIn user={user} passkeys={await listPasskeys(c)} deleting={deleting} />
      </Layout>,
      422,
    );
  }
  return c.redirect("/account", 303);
});
