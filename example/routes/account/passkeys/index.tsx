import { defineHandler } from "void";
import { requireAuth } from "void/auth";
import { AccountSignedIn, PasskeyList } from "../../../src/components/account.tsx";
import { Layout } from "../../../src/components/layout.tsx";
import { listPasskeys } from "../../../src/passkeys.tsx";
import { frameRequest } from "../../../src/turbo.tsx";

// GET /account/passkeys: the list's frame alone when the frame asked (it reloads after a passkey is added), the
// account page otherwise.
export const GET = defineHandler(async (c) => {
  const user = requireAuth(c, { throwRedirect: "/account" });
  const passkeys = await listPasskeys(c);
  if (frameRequest(c) === "passkeys") {
    return c.html(<PasskeyList passkeys={passkeys} />);
  }
  return c.html(
    <Layout c={c} title="Account">
      <AccountSignedIn user={user} passkeys={passkeys} />
    </Layout>,
  );
});
