// Someone with no browser asking for a sign-in code: Better Auth's own route, which the email form calls for a
// browser (src/sign-in.ts). The code goes where every code goes on a dev server, Void's inbox (otp.js). Maestro runs
// this script (parts/sender.yaml), with the flow's APP_URL and the EMAIL it passes.
const answer = http.post(APP_URL + "/api/auth/email-otp/send-verification-otp", {
  headers: { "Content-Type": "application/json", Origin: APP_URL },
  body: JSON.stringify({ email: EMAIL, type: "sign-in" }),
});
if (!answer.ok) {
  throw new Error("Asking for a code for " + EMAIL + " answered " + answer.status);
}
