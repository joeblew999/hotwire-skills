import { passkey } from "@better-auth/passkey";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { defineAuth } from "void/auth";

/** The address someone signing up with a passkey typed, which the page sends as the passkey plugin's `context`. */
function signUpEmail(context: string | null | undefined): string {
  const email = (context ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new APIError("BAD_REQUEST", { message: "Enter a valid email address." });
  }
  return email;
}

const taken = () =>
  new APIError("BAD_REQUEST", { message: "That address has an account: sign in to it." });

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
      // With requireSession off, the passkey plugin no longer asks that a signed-in person's session be fresh
      // (Better Auth's freshAge, a day) before it adds a passkey to their account. It still must be: a passkey
      // outlives the session that added it. Deleting the account asks the same, by Better Auth itself; from here
      // the person is told what to do.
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
        update: {
          // An account made with a passkey has an address that no one has proven. When a sign-in code proves it,
          // whoever has the mailbox may not be who made the account: Better Auth ends the account's sessions and
          // marks the address verified (its only change to a user on that route), and the passkeys made before
          // go too. Confirming the address from the account page, signed in, keeps them.
          async after(user, ctx) {
            if (ctx?.path === "/sign-in/email-otp") {
              await ctx.context.adapter.deleteMany({
                model: "passkey",
                where: [{ field: "userId", value: user.id }],
              });
            }
          },
        },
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
          // Signed out, a passkey makes the account ("Sign up with Passkey", docs/sign-in.md): the plugin then asks
          // who the passkey is for (resolveUser), and once the passkey is checked, afterVerification makes the
          // account, which the plugin signs in (the page asks it to: createSession).
          requireSession: false,
          async resolveUser({ ctx, context }) {
            const email = signUpEmail(context);
            if (await ctx.context.internalAdapter.findUserByEmail(email)) {
              throw taken();
            }
            // No account yet, so no id: this one only names the request, until the passkey is checked.
            return { id: `signup:${crypto.randomUUID()}`, name: email, displayName: email };
          },
          async afterVerification({ ctx, user, context }) {
            if (await ctx.context.internalAdapter.findUserById(user.id)) {
              // An account's own new passkey: every open web or mobile session of it updates its passkey list.
              const { live } = await import("./src/live.ts");
              await live.publish(
                `user:${user.id}`,
                '<turbo-stream action="refresh"></turbo-stream>',
                {
                  type: "turbo-stream",
                },
              );
              return;
            }
            // A new account. Nothing proves the address is this person's, so it is not verified: the account page
            // asks them to confirm it with a code, and until then a sign-in code to that address takes the account
            // over (databaseHooks, below).
            const email = signUpEmail(context);
            if (await ctx.context.internalAdapter.findUserByEmail(email)) {
              throw taken();
            }
            const made = await ctx.context.internalAdapter.createUser(
              { email, name: "", emailVerified: false },
              { method: "passkey" },
            );
            return { userId: made.id };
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
