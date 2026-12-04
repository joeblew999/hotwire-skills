import { defineHandler } from "void";
import { getAuth } from "void/auth";
import {
  AccountSignedIn,
  PasskeyRenameForm,
  PasskeyRow,
} from "../../../../src/components/account.tsx";
import { Layout } from "../../../../src/components/layout.tsx";
import { goneOrThrow, listPasskeys, passkeyRemoved } from "../../../../src/passkeys.tsx";
import { signedIn } from "../../../../src/sign-in.ts";
import { acceptsStream, broadcast, Stream, streamResponse } from "../../../../src/turbo.tsx";

// POST /account/passkeys/:id: renames a passkey, in place on this page and on the user's other open pages.
export const POST = defineHandler(async (c) => {
  const user = signedIn(c);
  // Always there: the folder is [id].
  const id = c.req.param("id") ?? "";
  const form = await c.req.formData();
  const name = String(form.get("name") ?? "").trim();

  if (!name) {
    const passkeys = await listPasskeys(c);
    const current = passkeys.find((item) => item.id === id);
    if (!current) {
      return c.redirect("/account", 303);
    }
    if (acceptsStream(c)) {
      return streamResponse(
        c,
        <Stream action="replace" target={`passkey_${id}_frame`}>
          <PasskeyRenameForm passkey={current} error="Write a name first." />
        </Stream>,
        422,
      );
    }
    return c.html(
      <Layout c={c} title="Account">
        <AccountSignedIn user={user} passkeys={passkeys} />
      </Layout>,
      422,
    );
  }

  const passkey = await getAuth(c)
    .api.updatePasskey({ body: { id, name }, headers: c.req.raw.headers })
    .then(
      (result) => result.passkey,
      (error: unknown) => goneOrThrow(c, id, error),
    );
  const stream = passkey ? (
    <Stream action="replace" target={`passkey_${id}`}>
      <PasskeyRow passkey={passkey} />
    </Stream>
  ) : (
    await passkeyRemoved(c, id)
  );
  await broadcast(`user:${user.id}`, stream);

  if (acceptsStream(c)) {
    return streamResponse(c, stream);
  }
  return c.redirect("/account", 303);
});
