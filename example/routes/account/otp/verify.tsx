import { defineHandler } from "void";
import { AuthPanel } from "../../../src/components/account.tsx";
import { Layout } from "../../../src/components/layout.tsx";
import { authErrorMessage, authRoute, signInFields } from "../../../src/sign-in.ts";
import { acceptsStream, refreshOrRedirect, Stream, streamResponse } from "../../../src/turbo.tsx";

// POST /account/otp/verify: signs in with the code from the email, and goes where the form said; a wrong code
// replaces the panel with the code's form and Better Auth's error.
export const POST = defineHandler(async (c) => {
  const form = await c.req.formData();
  const { email, standalone, resetHref, redirectTo, title } = signInFields(c, form);
  const otp = String(form.get("otp") ?? "").replaceAll(/\D/g, "");

  const renderError = (error: string) => {
    const panel = (
      <AuthPanel
        step="otp"
        email={email}
        error={error}
        redirectTo={redirectTo}
        resetHref={resetHref}
        standalone={standalone}
      />
    );
    if (acceptsStream(c)) {
      return streamResponse(
        c,
        <Stream action="replace" target="auth_panel">
          {panel}
        </Stream>,
        422,
      );
    }
    return c.html(
      <Layout c={c} title={title}>
        {panel}
      </Layout>,
      422,
    );
  };

  if (!email || otp.length !== 6) {
    return renderError("Enter the 6-digit code.");
  }

  try {
    await authRoute(c, "/sign-in/email-otp", { email, otp });
  } catch (error) {
    return renderError(authErrorMessage(error, "That code is invalid or expired."));
  }

  return refreshOrRedirect(c, redirectTo);
});
