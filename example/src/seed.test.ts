import { expect, it } from "vitest";
import { seedMessages } from "../db/seed.ts";

// The rows `void db seed` inserts (db/seed.ts).
it("starts the data with messages the page can show, each from someone with a name", () => {
  const now = Date.now();
  const rows = seedMessages(now);
  expect(rows.length).toBeGreaterThan(0);
  expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  for (const row of rows) {
    expect(row.body).toMatch(/\S/);
    expect(row.author).toMatch(/\S/);
    expect(row.userId).toBeNull();
    expect(row.at).toBeLessThan(now);
  }
  // Oldest first in the file, so the newest on the page is the last one.
  const times = rows.map((row) => row.at);
  expect(times).toEqual([...times].sort((a, b) => a - b));
});
