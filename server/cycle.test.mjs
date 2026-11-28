import assert from "node:assert/strict";
import test from "node:test";
import {
  cycleSummary,
  sharedForecast,
  predict,
  recordOf,
} from "../src/cycle.ts";

const at = (starts, ends = []) => ({ starts, ends });

test("cycle prediction averages recent gaps and rolls past due dates forward", () => {
  assert.equal(predict(at([]), "2026-11-27"), null);
  // One start: assume 28 days and a 5-day period, a single predicted day.
  const one = predict(at(["2026-11-10"]), "2026-11-27");
  assert.deepEqual(
    [one.length, one.periodLength, one.next, one.from, one.to, one.days],
    [28, 5, "2026-12-08", "2026-12-08", "2026-12-08", 11],
  );
  // Gaps of 30 and 32 average to 31; a 90-day gap (a missed record) is ignored.
  const p = predict(
    at(["2026-05-01", "2026-07-30", "2026-08-29", "2026-09-30"]),
    "2026-10-20",
  );
  assert.deepEqual(
    [p.length, p.next, p.from, p.to, p.irregular],
    [31, "2026-10-31", "2026-10-30", "2026-11-01", false],
  );
  // A late record still points ahead, never into the past.
  assert.equal(predict(at(["2026-08-01"]), "2026-11-27").next, "2026-12-19");
});

test("logged ends set the period length and close the current period", () => {
  const r = at(
    ["2026-09-01", "2026-09-29", "2026-10-27"],
    ["2026-09-04", "2026-10-02"],
  );
  // 4 days each time, so day 4 after the last start is still the period.
  assert.equal(predict(r, "2026-10-30").periodLength, 4);
  assert.equal(predict(r, "2026-10-30").during, 4);
  assert.equal(predict(r, "2026-10-31").during, 0);
  r.ends.push("2026-10-28");
  assert.equal(predict(r, "2026-10-29").during, 0);
});

test("cycles that swing more than a week are irregular and get a range", () => {
  const p = predict(
    at(["2026-07-01", "2026-07-25", "2026-08-30", "2026-09-26"]),
    "2026-10-01",
  );
  assert.deepEqual([p.length, p.irregular], [29, true]);
  assert.ok(p.from < p.next && p.next < p.to);
});

test("records that do not parse read as empty", () => {
  assert.deepEqual(recordOf("nope"), { starts: [], ends: [] });
  assert.deepEqual(recordOf('{"starts":["2026-01-01"]}'), {
    starts: ["2026-01-01"],
    ends: [],
  });
});

test("a malformed shared entry leaves valid dates usable on the partner's home", () => {
  const record = recordOf(JSON.stringify({
    starts: ["2026-11-27", null, "unknown", "2026-02-30"],
    ends: ["2026-02-29", {}, "2024-02-29"],
  }));
  assert.deepEqual(record, { starts: ["2026-11-27"], ends: ["2024-02-29"] });
  assert.equal(predict(record, "2026-11-28").during, 2);
  assert.equal(predict(record, "2026-12-25").next, "2026-12-25");
});

test("shared predictions contain only the forecast and the end of the current status", () => {
  const summary = cycleSummary(
    { starts: ["2026-08-01", "2026-11-25"], ends: [] },
    "2026-11-26",
  );
  assert.deepEqual(Object.keys(JSON.parse(summary)).sort(), [
    "activeUntil",
    "from",
    "next",
    "to",
  ]);
  assert.equal(sharedForecast(summary, "2026-11-26").during, true);
  assert.equal(sharedForecast(summary, "2026-12-01").during, false);
  assert.equal(sharedForecast(summary, "2027-03-01"), null);
  assert.equal(sharedForecast("bad", "2026-11-26"), null);
});
