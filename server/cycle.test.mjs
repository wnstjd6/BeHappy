import assert from "node:assert/strict";
import test from "node:test";
import { predict } from "../src/cycle.ts";

test("cycle prediction averages recent gaps and rolls past due dates forward", () => {
  assert.equal(predict([], "2026-11-27"), null);
  // One start: assume 28 days.
  assert.deepEqual(predict(["2026-11-10"], "2026-11-27"), {
    length: 28,
    last: "2026-11-10",
    next: "2026-12-08",
    during: 0,
    days: 11,
  });
  // Gaps of 30 and 32 average to 31; a 90-day gap (a missed record) is ignored.
  const p = predict(
    ["2026-05-01", "2026-07-30", "2026-08-29", "2026-09-30"],
    "2026-10-20",
  );
  assert.deepEqual([p.length, p.next, p.days], [31, "2026-10-31", 11]);
  // Inside the first five days it counts the day of the period.
  assert.equal(predict(["2026-11-25"], "2026-11-27").during, 3);
  // A late record still points ahead, never into the past.
  assert.equal(predict(["2026-08-01"], "2026-11-27").next, "2026-12-19");
});
