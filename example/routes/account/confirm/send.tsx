import { defineHandler } from "void";
import { getUser } from "void/auth";
import { AccountSignedIn, ConfirmPanel } from "../../../src/components/account.tsx";
import { Layout } from "../../../src/components/layout.tsx";
import { listPasskeys } from "../../../src/passkeys.tsx";
import { authErrorMessage, authRoute } from "../../../src/sign-in.ts";
import { acceptsStream, refreshOrRedirect, Stream, streamResponse } from "../../../src/turbo.tsx";

// POST /account/confirm/send: emails a code to the address of an account made with a passkey, whose address no one
// has proven, and replaces the confirm panel with the code's form, or with its error. The address is the account's
// own, never one the form names.
export const POST = defineHandler(async (c) => {
  const user = getUser();
  if (!user || user.emailVerified) {
    return refreshOrRedirect(c, "/account");
  }
  let confirm: Omit<Parameters<typeof ConfirmPanel>[0], "email"> = {
    step: "code",
    notice: "A 6-digit code is on its way.",
  };
  try {
    await authRoute(c, "/email-otp/send-verification-otp", {
      email: user.email,
      type: "email-verification",
    });
  } catch (error) {
    confirm = { step: "ask", error: authErrorMessage(error, "Could not send code.") };
  }
  const status = confirm.error ? 422 : 200;
  if (acceptsStream(c)) {
    return streamResponse(
      c,
      <Stream action="replace" target="confirm_panel">
        <ConfirmPanel {...confirm} email={user.email} />
      </Stream>,
      status,
    );
  }
  return c.html(
    <Layout c={c} title="Account">
      <AccountSignedIn user={user} passkeys={await listPasskeys(c)} confirm={confirm} />
    </Layout>,
    status,
  );
});
