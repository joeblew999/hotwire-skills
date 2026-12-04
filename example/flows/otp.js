// A code from an email, read where a developer reads it: Void's email inbox on the dev server (/__void/inbox), where
// every email the app sends locally lands, newest first. The newest one to EMAIL carries the code in its subject
// (src/email.ts). Maestro runs this script on this Mac, with APP_URL and INBOX_TOKEN (Void's inbox token) from the
// task. A deployed app sends real email and has no inbox to read: the task runs no flow that needs this against one
// (tasks/flows.ts).
const inbox = http.get(APP_URL + "/__void/inbox", {
  headers: { "x-void-dev-trigger": INBOX_TOKEN },
});
if (!inbox.ok) {
  throw new Error("GET /__void/inbox answered " + inbox.status);
}
const subject = /(?:sign-in|verification) code: (\d{6})/;
const row = inbox.body.split("<tr>").find((r) => r.indexOf(EMAIL) !== -1 && subject.test(r));
if (!row) {
  throw new Error("No code for " + EMAIL + " in Void's inbox");
}
output.otp = subject.exec(row)[1];
