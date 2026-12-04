import { defineHandler } from "void";
import { getAuth } from "void/auth";
import { goneOrThrow, passkeyRemoved } from "../../../../src/passkeys.tsx";
import { signedIn } from "../../../../src/sign-in.ts";
import { acceptsStream, broadcast, streamResponse } from "../../../../src/turbo.tsx";

// POST /account/passkeys/:id/delete: removes a passkey, from this page and from the user's other open pages.
export const POST = defineHandler(async (c) => {
  const user = signedIn(c);
  // Always there: the folder is [id].
  const id = c.req.param("id") ?? "";
  await getAuth(c)
    .api.deletePasskey({ body: { id }, headers: c.req.raw.headers })
    .catch((error: unknown) => goneOrThrow(c, id, error));
  const stream = await passkeyRemoved(c, id);
  await broadcast(`user:${user.id}`, stream);

  if (acceptsStream(c)) {
    return streamResponse(c, stream);
  }
  return c.redirect("/account", 303);
});
