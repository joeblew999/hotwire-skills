import { defineHandler } from "void";
import { AuthPanel } from "../../../src/components/account.tsx";
import { Layout } from "../../../src/components/layout.tsx";
import { authErrorMessage, authRoute, signInFields } from "../../../src/sign-in.ts";
import { acceptsStream, Stream, streamResponse } from "../../../src/turbo.tsx";

// POST /account/otp/send: emails a sign-in code, and replaces the panel with the code's form, or with the email
// form and its error.
export const POST = defineHandler(async (c) => {
  const { email, standalone, resetHref, redirectTo, title } = signInFields(
    c,
    await c.req.formData(),
  );

  const renderPanel = (props: Parameters<typeof AuthPanel>[0], status: 200 | 422 = 200) => {
    const panel = <AuthPanel {...props} />;
    if (acceptsStream(c)) {
      return streamResponse(
        c,
        <Stream action="replace" target="auth_panel">
          {panel}
        </Stream>,
        status,
      );
    }
    return c.html(
      <Layout c={c} title={title}>
        {panel}
      </Layout>,
      status,
    );
  };

  if (!email || !email.includes("@")) {
    return renderPanel(
      {
        step: "email",
        email,
        error: "Enter a valid email address.",
        redirectTo,
        resetHref,
        standalone,
      },
      422,
    );
  }

  try {
    await authRoute(c, "/email-otp/send-verification-otp", { email, type: "sign-in" });
  } catch (error) {
    return renderPanel(
      {
        step: "email",
        email,
        error: authErrorMessage(error, "Could not send code."),
        redirectTo,
        resetHref,
        standalone,
      },
      422,
    );
  }

  return renderPanel({
    step: "otp",
    email,
    notice: "A 6-digit code is on its way.",
    redirectTo,
    resetHref,
    standalone,
  });
});
