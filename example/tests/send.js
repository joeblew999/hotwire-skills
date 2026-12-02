// Another browser sending a message: the form posted without asking for streams, so the server stores it,
// broadcasts it to every page following "messages", and redirects. Maestro runs this script (live-updates.yaml),
// with the flow's APP_URL and the TEXT it passes.
const answer = http.post(APP_URL + "/messages", {
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: "body=" + encodeURIComponent(TEXT),
});
if (!answer.ok) {
  throw new Error("POST /messages answered " + answer.status);
}
