import assert from "node:assert/strict";
import { test } from "node:test";
import { privateLetterSearch } from "../src/letter-search.ts";

const space = {
  members: [{ id: "a", name: "연인" }],
  letters: [
    { id: "readable", author: "a", title: "기념일", body: "같이 걸은 밤" },
    { id: "sealed", author: "a", title: "크리스마스", body: null },
  ],
};

test("private letter queries share one load and only match visible text", async () => {
  let loads = 0;
  const find = privateLetterSearch(async () => {
    loads++;
    return space;
  });
  assert.deepEqual(await Promise.all([find("연인 밤"), find("크리스마스")]), [
    ["readable"],
    ["sealed"],
  ]);
  assert.deepEqual(await find("걸은"), ["readable"]);
  assert.equal(loads, 1);
});

test("a failed letter index retries and a new search sees changed visibility", async () => {
  let attempts = 0;
  const find = privateLetterSearch(async () => {
    if (++attempts === 1) throw Error("offline");
    return space;
  });
  await assert.rejects(find("밤"), /offline/);
  assert.deepEqual(await find("밤"), ["readable"]);
  const next = privateLetterSearch(async () => ({ ...space, letters: [] }));
  assert.deepEqual(await next("밤"), []);
});
