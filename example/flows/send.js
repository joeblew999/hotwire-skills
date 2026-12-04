// Another browser sending a message: the form posted without asking for streams, by someone signed in (COOKIE, their
// session, from parts/sender.yaml), so the server stores it, broadcasts it to every page following "messages", and
// redirects to the messages. Maestro runs this script (live-updates.yaml), with the flow's APP_URL and the TEXT it
// passes. Signed out, the server redirects to signing in instead, and stores nothing: the page that comes back
// then has no such message.
const answer = http.post(APP_URL + "/messages", {
  headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: COOKIE },
  body: "body=" + encodeURIComponent(TEXT),
});
if (!answer.ok) {
  throw new Error("POST /messages answered " + answer.status);
}
if (answer.body.indexOf(TEXT) === -1) {
  throw new Error("POST /messages stored no message: is the sender signed in?");
}
