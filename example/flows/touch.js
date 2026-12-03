// A finger on the device's fingerprint reader, which answers the page's request for a passkey. The command that runs
// the flow gives the browser a reader (tasks/reader.ts) and the flow its address, READER. The finger stays for as
// long as the page takes to ask.
const touch = http.post(READER + "/touch", { body: "" });
if (!touch.ok) {
  throw new Error("The reader was touched, and answered " + touch.status + ": " + touch.body);
}
