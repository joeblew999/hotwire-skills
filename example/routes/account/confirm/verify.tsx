import { defineHandler } from "void";
import { getUser } from "void/auth";
import { AccountSignedIn, ConfirmPanel } from "../../../src/components/account.tsx";
import { Layout } from "../../../src/components/layout.tsx";
import { listPasskeys } from "../../../src/passkeys.tsx";
import { authErrorMessage, authRoute } from "../../../src/sign-in.ts";
import { acceptsStream, refreshOrRedirect, Stream, streamResponse } from "../../../src/turbo.tsx";

// POST /account/confirm/verify: confirms the account's address with the code from the email, signed in, so the
// account keeps its passkeys (a sign-in code would remove them: auth.ts). A wrong code replaces the confirm panel
// with the code's form and Better Auth's error.
export const POST = defineHandler(async (c) => {
  const user = getUser();
  if (!user || user.emailVerified) {
    return refreshOrRedirect(c, "/account");
  }
  const otp = String((await c.req.formData()).get("otp") ?? "").replaceAll(/\D/g, "");
  let error = otp.length === 6 ? "" : "Enter the 6-digit code.";
  if (!error) {
    try {
      await authRoute(c, "/email-otp/verify-email", { email: user.email, otp });
      return refreshOrRedirect(c, "/account");
    } catch (error_) {
      error = authErrorMessage(error_, "That code is invalid or expired.");
    }
  }
  const confirm: Omit<Parameters<typeof ConfirmPanel>[0], "email"> = { step: "code", error };
  if (acceptsStream(c)) {
    return streamResponse(
      c,
      <Stream action="replace" target="confirm_panel">
        <ConfirmPanel {...confirm} email={user.email} />
      </Stream>,
      422,
    );
  }
  return c.html(
    <Layout c={c} title="Account">
      <AccountSignedIn user={user} passkeys={await listPasskeys(c)} confirm={confirm} />
    </Layout>,
    422,
  );
});
