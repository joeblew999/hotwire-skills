# Forms

A form is an ordinary `<form method="post">`. Turbo submits it with `fetch` and expects one of three answers:

| The form | Answer with |
|---|---|
| Succeeded | A `303` redirect to the next page: `c.redirect("/", 303)`. Turbo follows it |
| Succeeded, and you want to change just part of the page | Turbo Streams (below) |
| Has errors | Status `422` with the form rendered again, errors included. Turbo shows it |

A `200` page in answer to a POST is not shown. Turbo stays on the current page and the form looks dead. That
is the most common mistake.

## The example's form

[`src/app.tsx`](../example/src/app.tsx) handles `POST /messages`:

```tsx
app.post("/messages", async (c) => {
  const form = await c.req.formData();
  const body = String(form.get("body") ?? "").trim();
  const standalone = form.has("standalone");
  const inline = acceptsStream(c) && !standalone;

  if (!body) {
    // inline: a stream that replaces the form with its error, status 422
    // standalone: the whole page again, status 422
  }

  const message = await createMessage(body);
  // … broadcast it (see Live updates), then:
  if (inline) return streamResponse(c, <>{prepend}{newForm}</>);
  return refreshOrRedirect(c, "/");
});
```

The same form appears in two places. On the messages page it is *inline*, so the answer changes the page in
place. On `/messages/new` it is *standalone*, its own page and a modal in the phone apps, so the answer is a
redirect. A hidden `standalone` field tells them apart.

## Turbo Streams

When Turbo submits a form, its `Accept` header includes `text/vnd.turbo-stream.html`. If you answer with that
content type, Turbo applies each `<turbo-stream>` element in the answer instead of navigating:

```html
<turbo-stream action="prepend" target="messages">
  <template><li id="message_42">…</li></template>
</turbo-stream>
<turbo-stream action="replace" target="message_form">
  <template><form id="message_form">…</form></template>
</turbo-stream>
```

[`src/turbo.tsx`](../example/src/turbo.tsx) has the helpers: `acceptsStream(c)`, the `<Stream>` component, and
`streamResponse(c, streams, status)`. The actions are `append`, `prepend`, `replace`, `update`, `remove`,
`before`, `after` and `refresh`. `target` is an element's `id`, and `targets` is a CSS selector.

Give every element a stream changes a stable `id` (`message_${id}`), and render it with the same component
everywhere (the page, the stream, the broadcast). The example uses `MessageItem` for all three.

Reference: https://turbo.hotwired.dev/handbook/streams

## After the form

[`reset_form_controller.ts`](../example/src/controllers/reset_form_controller.ts) empties the form when Turbo
reports success:

```html
<form data-controller="reset-form" data-action="turbo:submit-end->reset-form#reset">
```

Add `data-turbo-submits-with="Sending…"` to a submit button to relabel it while the request runs, and
`data-turbo-confirm="Sure?"` to the form to ask first.

## Check

```sh
curl -i -X POST -H 'Accept: text/vnd.turbo-stream.html' --data-urlencode body=hi localhost:5173/messages
curl -i -X POST -H 'Accept: text/vnd.turbo-stream.html' --data-urlencode body= localhost:5173/messages
```

The first returns `200` with `Content-Type: text/vnd.turbo-stream.html`, and the second returns `422`.
`npm test` checks both ([Testing](09-testing.md)).

## When it does not work

| Symptom | Cause |
|---|---|
| Nothing happens on submit | The server answered `200` HTML. Answer `303`, `422` or a stream |
| Errors are not shown | The status is `200`; use `422` |
| A stream answer changes nothing | Wrong `Content-Type`, content not inside `<template>`, or no element with the `target` id |
| A standalone form shows nothing after success | It got a stream for elements that page does not have; it wants a redirect |
