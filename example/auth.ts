import { passkey } from "@better-auth/passkey";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { defineAuth } from "void/auth";

/** What a signed-in person does only with a session no older than Better Auth's freshAge (a day), and what they are
 * told with an older one. There is no password here to ask for again. */
const fresh = new Map([
  ["/passkey/generate-register-options", "Sign in again to add a passkey."],
  ["/passkey/verify-registration", "Sign in again to add a passkey."],
  ["/delete-user", "Sign in again to delete your account."],
]);

function androidApkOrigin(fingerprint: unknown): string | null {
  if (typeof fingerprint !== "string" || fingerprint.trim() === "") {
    return null;
  }
  const bytes = fingerprint
    .trim()
    .split(":")
    .map((part) => Number.parseInt(part, 16));
  if (bytes.length !== 32 || bytes.some((value) => Number.isNaN(value))) {
    return null;
  }
  const binary = String.fromCharCode(...bytes);
  const base64url = btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  return `android:apk-key-hash:${base64url}`;
}

export default defineAuth(({ defaults, request, env }) => {
  const url = new URL(request.url);
  // A passkey belongs to the name the page is at, which WebAuthn requires to be a domain, never an address made of
  // numbers: the deployed app's domain, or a dev server's own name under .localhost (tasks/lib.ts, devHostOf).
  const rpID = url.hostname;
  const androidOrigin = androidApkOrigin(env.ANDROID_SHA256_FINGERPRINT);
  // Who may hand in a passkey: the page, and the phone apps, which ask the system themselves. iOS then names the
  // domain alone as where it was asked (no port, which a dev server's address has); Android names the app's key.
  const origins = [
    ...new Set([url.origin, `https://${url.hostname}`, ...(androidOrigin ? [androidOrigin] : [])]),
  ];

  return {
    ...defaults,
    appName: "Hotwire on Void",
    // Passwordless: Email OTP for sign-in and recovery, Passkeys for one-tap biometric login.
    emailAndPassword: { enabled: false },
    // "Delete account", on the account page (routes/account/delete.tsx), is Better Auth's /delete-user.
    user: { ...defaults.user, deleteUser: { enabled: true } },
    hooks: {
      // A passkey outlives the session that added it, and a deleted account does not come back: Better Auth does
      // both only with a fresh session (its freshAge, a day). Checked here first, so the person is told what to do.
      before: createAuthMiddleware(async (ctx) => {
        const message = fresh.get(ctx.path);
        if (!message) {
          return;
        }
        const session = await getSessionFromCtx(ctx);
        const freshAge = ctx.context.sessionConfig.freshAge * 1000;
        if (
          session &&
          freshAge !== 0 &&
          Date.now() - new Date(session.session.createdAt).getTime() >= freshAge
        ) {
          throw new APIError("FORBIDDEN", { message });
        }
      }),
    },
    databaseHooks: {
      user: {
        delete: {
          // A deleted account's passkeys go with it. D1 removes them by itself, as the passkey table refers to
          // the user (db/migrations); said here, it holds on any database.
          async before(user, ctx) {
            await ctx?.context.adapter.deleteMany({
              model: "passkey",
              where: [{ field: "userId", value: user.id }],
            });
          },
          // Its messages stay, without what said whose they were, and its other open pages are told: they are
          // signed out now. Both are loaded here, not with this file (see sendVerificationOTP, below).
          async after(user) {
            const { forgetAuthor } = await import("./src/messages.ts");
            await forgetAuthor(user.id);
            const { live } = await import("./src/live.ts");
            await live.publish(
              `user:${user.id}`,
              '<turbo-stream action="refresh"></turbo-stream>',
              {
                type: "turbo-stream",
              },
            );
          },
        },
      },
    },
    plugins: [
      passkey({
        rpName: "Hotwire on Void",
        rpID,
        origin: origins,
        registration: {
          // An account's new passkey: every open web or mobile session of it updates its passkey list. An account
          // is made by an email code alone (emailOTP, below), so a passkey is always a signed-in person's: the
          // address is proven before anything is tied to it, and the code is the way back in when a passkey is lost.
          async afterVerification({ user }) {
            const { live } = await import("./src/live.ts");
            await live.publish(
              `user:${user.id}`,
              '<turbo-stream action="refresh"></turbo-stream>',
              {
                type: "turbo-stream",
              },
            );
          },
        },
      }),
      emailOTP({
        otpLength: 6,
        expiresIn: 300,
        // The database keeps a hash, never a code that works.
        storeOTP: "hashed",
        // Better Auth sends it in the background, after answering: the form says the code is on its way either way,
        // and a failed send shows in the server's log. src/email.ts is loaded when a code is sent, not with this
        // file: Void also reads auth.ts by itself to write the auth tables' schema, under `vp test` too, where
        // void/email's address checker (CommonJS) can't load.
        async sendVerificationOTP({ email, otp, type }) {
          const { sendCode } = await import("./src/email.ts");
          await sendCode(email, otp, type);
        },
      }),
    ],
  };
});
