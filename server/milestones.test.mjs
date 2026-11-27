import assert from "node:assert/strict";
import test from "node:test";
import { milestones, nextBirthday } from "../src/milestones.ts";

test("milestones count the first day as day 1 and keep the past", () => {
  const list = milestones("2026-07-09", "2026-11-27");
  const find = (title) => list.find((m) => m.title === title);
  assert.deepEqual(find("100일"), {
    title: "100일",
    date: "2026-10-16",
    days: -42,
  });
  assert.deepEqual(find("200일"), {
    title: "200일",
    date: "2027-01-24",
    days: 58,
  });
  assert.equal(find("1주년").date, "2027-07-09");
  assert.equal(find("처음 만난 날").days, -141);
  assert.deepEqual(
    [find("10일").date, find("50일").date],
    ["2026-07-18", "2026-08-27"],
  );
  // Three years ahead and no further.
  assert.ok(find("3주년") && !find("4주년"));
  assert.deepEqual(
    list.map((m) => m.date),
    [...list.map((m) => m.date)].sort(),
  );
});

test("birthdays roll to next year once passed, Feb 29 lands on Feb 28", () => {
  assert.deepEqual(nextBirthday("2008-02-03", "2026-11-27"), {
    date: "2027-02-03",
    days: 68,
    age: 19,
  });
  assert.deepEqual(nextBirthday("2000-11-27", "2026-11-27"), {
    date: "2026-11-27",
    days: 0,
    age: 26,
  });
  assert.equal(nextBirthday("2000-02-29", "2026-11-27").date, "2027-02-28");
});
