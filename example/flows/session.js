// Someone with no browser signing in with the code they asked for (ask.js): Better Auth's own route, which the
// code's form calls for a browser. The session is the cookie the answer sets, kept in output.cookie for send.js.
// Maestro gives a script the answer's headers by their lower-case names, each one's values joined with commas.
const answer = http.post(APP_URL + "/api/auth/sign-in/email-otp", {
  headers: { "Content-Type": "application/json", Origin: APP_URL },
  body: JSON.stringify({ email: EMAIL, otp: OTP }),
});
if (!answer.ok) {
  throw new Error("Signing " + EMAIL + " in answered " + answer.status);
}
const cookie = /[\w.-]*session_token=[^;,\s]+/.exec(answer.headers["set-cookie"] || "");
if (!cookie) {
  throw new Error("Signing " + EMAIL + " in set no session cookie");
}
output.cookie = cookie[0];
