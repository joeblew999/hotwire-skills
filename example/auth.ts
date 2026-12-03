import { passkey } from "@better-auth/passkey";
import { emailOTP } from "better-auth/plugins";
import { defineAuth } from "void/auth";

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
    plugins: [
      passkey({
        rpName: "Hotwire on Void",
        rpID,
        origin: origins,
        registration: {
          async afterVerification({ user }) {
            // Notify every open web or mobile session for this user so passkey lists update live.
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
