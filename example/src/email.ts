import { sendEmail } from "void/email";

// The app's email, Void's own. On a dev server every message lands in Void's inbox (/__void/inbox, whose address the
// server prints when it starts); deployed, it goes out from the project's sender on Void's platform, or from
// void.config.ts's email.from on your own Cloudflare account. Void sets all of that up because a file it scans (src/,
// routes/, middleware/) imports void/email: auth.ts, at the root, is not one of them.
export async function sendCode(email: string, otp: string, type: string): Promise<void> {
  const result = await sendEmail({
    to: email,
    subject: type === "sign-in" ? `Your sign-in code: ${otp}` : `Your verification code: ${otp}`,
    text: `Your one-time code is ${otp}. It expires in 5 minutes.`,
    html: `<p>Your one-time code is <strong>${otp}</strong>.</p><p>It expires in 5 minutes.</p>`,
  });
  if (!result.ok) {
    const failed =
      "error" in result ? result.error : result.deliveries.find((delivery) => !delivery.ok)?.error;
    throw new Error(`The code to ${email} was not sent: ${failed?.message ?? "unknown error"}`);
  }
}
