// The sign-in code, read where a developer reads it: Void's email inbox on the dev server (/__void/inbox), where
// every email the app sends locally lands, newest first. The newest one to EMAIL carries the code in its subject
// (auth.ts). Maestro runs this script on this Mac, with APP_URL and INBOX_TOKEN (Void's inbox token) from the task.
const inbox = http.get(APP_URL + "/__void/inbox", {
  headers: { "x-void-dev-trigger": INBOX_TOKEN },
});
if (!inbox.ok) {
  throw new Error("GET /__void/inbox answered " + inbox.status);
}
const row = inbox.body.split("<tr>").find((r) => r.indexOf(EMAIL) !== -1 && /sign-in code/.test(r));
if (!row) {
  throw new Error("No sign-in code for " + EMAIL + " in Void's inbox");
}
output.otp = /sign-in code: (\d{6})/.exec(row)[1];
