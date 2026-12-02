import { passkeyClient } from "@better-auth/passkey/client";
import { emailOTPClient } from "better-auth/client/plugins";
import { createAuthClient } from "void/client";

// Browser Better Auth client for WebAuthn passkeys. OTP forms go straight to the server through Turbo.
export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [passkeyClient(), emailOTPClient()],
});
