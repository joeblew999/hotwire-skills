import { defineHandler } from "void";
import { requireAuth } from "void/auth";
import { AccountSignedIn, PasskeyRenameForm } from "../../../../src/components/account.tsx";
import { Layout } from "../../../../src/components/layout.tsx";
import { notFound } from "../../../../src/components/not-found.tsx";
import { listPasskeys } from "../../../../src/passkeys.tsx";
import { frameRequest } from "../../../../src/turbo.tsx";

// GET /account/passkeys/:id/edit: the rename form, in the passkey's own frame when that frame asked.
export const GET = defineHandler(async (c) => {
  const user = requireAuth(c, { throwRedirect: "/account" });
  const passkeys = await listPasskeys(c);
  const passkey = passkeys.find((item) => item.id === c.req.param("id"));
  if (!passkey) {
    return notFound(c);
  }
  if (frameRequest(c) === `passkey_${passkey.id}_frame`) {
    return c.html(<PasskeyRenameForm passkey={passkey} />);
  }
  return c.html(
    <Layout c={c} title="Rename passkey">
      <AccountSignedIn user={user} passkeys={passkeys} />
    </Layout>,
  );
});
