import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createService as sqliteService, upcoming } from "./service.mjs";
import { postgresServiceFixtures } from "./pg-service-fixtures.mjs";
const createService = process.env.BEHAPPY_SERVICE_TEST_DATABASE_URL
  ? postgresServiceFixtures(process.env.BEHAPPY_SERVICE_TEST_DATABASE_URL)
  : sqliteService;
import {
  drawMealOptions,
  makeLadder,
  recommendMeals,
  traceLadder,
  wheelLanding,
} from "../src/meals.ts";
import { searchRecords } from "../src/search.ts";
import { yearAgo } from "../src/memories.ts";
import { rub } from "../src/strokes.ts";
import { nearbyCourse, searchPlaces, searchRegions } from "./nearby.mjs";
const create = {
  name: "한결",
  title: "우리의 밤",
  since: "2025-03-01",
  zone: "Asia/Seoul",
};
const shot = {
  image: Buffer.from([255, 216, 255, 224, 0, 1, 255, 217]).toString("base64"),
  caption: "오늘 밤",
  place: "우리 카페",
};
async function fixture(t) {
  let now = new Date("2026-11-20T14:59:00Z");
  const service = createService(":memory:", () => now);
  t.after(async () => await service.close());
  const r = service.handle;
  const a = (await r("POST", "/rooms", null, create)).token;
  const invite = (await r("GET", "/state", a)).invite;
  const b = (await r("POST", "/join", null, { invite, name: "이든" })).token;
  const state = async (token) => await r("GET", "/state", token);
  return { a, b, invite, r, state, move: (stamp) => (now = new Date(stamp)) };
}
test("unused invites expire, refresh for their owner and are consumed once", async (t) => {
  let now = new Date("2026-11-26T10:00:00Z");
  const service = createService(":memory:", () => now);
  t.after(() => service.close());
  const { token } = await service.handle("POST", "/rooms", null, create);
  const state = () => service.handle("GET", "/state/summary", token);
  const join = (invite) =>
    service.handle("POST", "/join", null, { name: "이든", invite });
  const original = (await state()).invite;
  assert.equal((await state()).invite, original);
  now = new Date(+now + 24 * 3600000);
  await assert.rejects(join(original), { status: 404 });
  const renewed = (await state()).invite;
  assert.notEqual(renewed, original);
  await join(renewed);
  assert.equal((await state()).invite, null);
  await assert.rejects(join(renewed), { status: 404 });
});

test("both partners' meal exclusions apply for one room-local day and can be cleared independently", async (t) => {
  const { a, b, state, r, move } = await fixture(t);
  const other = (await r("POST", "/rooms", null, create)).token;
  const day = (await state(a)).today;
  async function save(token, avoid) {
    return await r("PUT", "/meal-preference", token, { day, avoid });
  }
  await assert.rejects(
    async () => await save(null, "면"),
    (e) => e.status === 401,
  );
  await save(a, "매운 거랑 돈까스");
  await save(b, "면 요리, 해물");
  await save(b, "면 요리, 해물");
  const shared = (await state(b)).mealPreferences;
  assert.deepEqual((await state(a)).mealPreferences, shared);
  assert.equal(shared.length, 2);
  assert.deepEqual((await state(other)).mealPreferences, []);
  const { meals, unrecognized } = recommendMeals(shared.map((p) => p.avoid));
  assert.deepEqual(unrecognized, []);
  assert.ok(meals.length > 0);
  assert.ok(
    meals.every(
      (m) =>
        !m.tags.some((tag) => ["매운", "돈가스", "면", "해산물"].includes(tag)),
    ),
  );
  await assert.rejects(
    async () => await save(a, "a".repeat(121)),
    (e) => e.status === 400,
  );
  await save(a, "   ");
  assert.deepEqual(
    (await state(b)).mealPreferences.map((p) => p.avoid),
    ["면 요리, 해물"],
  );
  move("2026-11-20T15:01:00Z");
  assert.deepEqual((await state(b)).mealPreferences, []);
  await assert.rejects(
    async () => await save(b, "어제 메뉴"),
    (e) => e.status === 409,
  );
});
test("meal keywords handle aliases, narrower ingredients, unrecognized input and an empty shortlist", () => {
  const all = recommendMeals([""]).meals;
  assert.ok(all.length > 10);
  const { meals, unrecognized } = recommendMeals([
    "돼지 고기는 싫어요, 면은 안 땡겨요",
    "낯선메뉴",
  ]);
  assert.deepEqual(unrecognized, ["낯선메뉴"]);
  assert.ok(meals.some((m) => m.tags.includes("소고기")));
  assert.ok(
    meals.every((m) => !m.tags.includes("면") && !m.tags.includes("돼지고기")),
  );
  assert.deepEqual(recommendMeals(["화면, 회의"]).meals, all);
  assert.deepEqual(
    recommendMeals([
      "한식, 양식, 분식, 일식, 중식, 동남아, 인도식, 멕시코식, 중동식, 브런치, 해산물, 패스트푸드",
    ]).meals,
    [],
  );
  const wanted = recommendMeals(["매운 음식"], ["인도식", "브런치"]).meals;
  assert.ok(wanted.length > 0);
  assert.ok(
    wanted.every(
      (m) =>
        ["인도식", "브런치"].includes(m.cuisine) && !m.tags.includes("매운"),
    ),
  );
});
test("the meal wheel draws distinct eligible dishes and refreshes as many as possible", () => {
  const names = recommendMeals(["해산물", "매운 음식"], ["한식"]).meals.map(
    (m) => m.name,
  );
  const first = drawMealOptions(names, 4);
  const next = drawMealOptions(names, 4, first);
  assert.equal(new Set([...first, ...next]).size, 8);
  assert.ok([...first, ...next].every((n) => names.includes(n)));
  const small = names.slice(0, 5);
  const refresh = drawMealOptions(small, 4, small.slice(0, 4));
  assert.equal(new Set(refresh).size, 4);
  assert.ok(refresh.includes(small[4]));
  assert.deepEqual(drawMealOptions([], 4), []);
  assert.deepEqual(drawMealOptions(["냉모밀"], 2), ["냉모밀"]);
});
test("the pointer stays in the winning wedge at both edges and in the middle, including after a re-spin", () => {
  for (let count = 2; count <= 8; count++) {
    const width = 360 / count;
    for (let index = 0; index < count; index++) {
      let start = 0;
      for (const position of [0, 0.2, 0.5, 0.88, 1]) {
        const { end, rest } = wheelLanding(start, index, count, position);
        assert.ok(end >= start + 1080 - 1e-8);
        assert.ok(Math.abs((end % 360) - rest) < 1e-8);
        const underPointer = (360 - rest + width / 2) % 360;
        assert.equal(Math.floor(underPointer / width), index);
        if (position === 0 || position === 1) {
          const fromEdge = Math.min(
            underPointer % width,
            width - (underPointer % width),
          );
          assert.ok(fromEdge > 0 && fromEdge < width * 0.03);
        }
        start = rest;
      }
    }
  }
});
test("shuffling a two-choice ladder changes visible crossings and supports both destinations", (t) => {
  const names = ["냉모밀", "김밥"];
  const random = t.mock.method(Math, "random", () => 0);
  const first = makeLadder(names);
  const again = makeLadder(names, first.rungs);
  const crossings = (board) =>
    board.rungs.filter((lane) => lane !== null).length;
  assert.equal(crossings(first), 2);
  assert.equal(crossings(again), 3);
  assert.equal(traceLadder(first.rungs, 0).at(-1).lane, 0);
  assert.equal(traceLadder(again.rungs, 0).at(-1).lane, 1);

  random.mock.mockImplementation(() => 0.99);
  random.mock.mockImplementationOnce(() => 0);
  const sameCount = makeLadder(names);
  assert.equal(crossings(sameCount), crossings(first));
  assert.notDeepEqual(sameCount.rungs, first.rungs);
  const five = makeLadder(names, sameCount.rungs);
  assert.equal(crossings(five), 5);
  assert.equal(crossings(makeLadder(names, five.rungs)), 4);
});
test("every ladder start follows drawn rungs to a distinct menu for two to eight candidates", () => {
  for (let count = 2; count <= 8; count++) {
    const names = Array.from({ length: count }, (_, i) => "직접 입력 " + i);
    const { rungs, exits } = makeLadder(names);
    assert.equal(
      new Set(rungs.filter((lane) => lane !== null)).size,
      count - 1,
    );
    const results = names.map((_, start) => {
      const path = traceLadder(rungs, start);
      assert.deepEqual(path[0], { lane: start, row: 0 });
      for (let i = 1; i < path.length; i++) {
        const from = path[i - 1],
          to = path[i];
        if (to.row === from.row) {
          assert.equal(Math.abs(to.lane - from.lane), 1);
          assert.equal(Math.min(to.lane, from.lane), rungs[to.row - 1]);
        } else {
          assert.equal(to.row, from.row + 1);
          assert.equal(to.lane, from.lane);
        }
      }
      assert.equal(path.at(-1).row, rungs.length + 1);
      return exits[path.at(-1).lane];
    });
    assert.deepEqual(new Set(results), new Set(names));
  }
});
test("two device pairing, common title and single-use invite", async (t) => {
  const { a, b, invite, state, r } = await fixture(t);
  assert.equal((await state(b)).title, "우리의 밤");
  assert.equal((await state(a)).members.length, 2);
  assert.equal((await state(a)).invite, null);
  await assert.rejects(
    async () => await r("POST", "/join", null, { invite, name: "다른 사람" }),
    (e) => e.status === 404,
  );
  await r("PUT", "/room/title", b, { title: "행복하자" });
  assert.equal((await state(a)).title, "행복하자");
  await assert.rejects(
    async () => await r("GET", "/state", "x"),
    (e) => e.status === 401,
  );
});
test("uploads belong to shared local day, preserve earlier photos, support retries and isolate rooms", async (t) => {
  const { r, a, b, state, move } = await fixture(t);
  const room2 = (await r("POST", "/rooms", null, create)).token;
  const first = await r("POST", "/photos", a, { ...shot, request: "one" });
  assert.deepEqual(
    (await r("POST", "/photos", a, { ...shot, request: "one" })).id,
    first.id,
  );
  await r("POST", "/photos", b, { ...shot, request: "two" });
  await r("POST", "/photos", a, { ...shot, request: "three" });
  assert.deepEqual(
    (await state(b)).photos.map((p) => p.day),
    Array(3).fill("2026-11-20"),
  );
  move("2026-11-20T15:01:00Z");
  await r("POST", "/photos", a, { ...shot, request: "new-day" });
  assert.equal((await state(a)).photos[0].day, "2026-11-21");
  assert.equal((await state(room2)).photos.length, 0);
  await assert.rejects(
    async () => await r("GET", "/photos/" + first.id, room2),
    (e) => e.status === 404,
  );
  assert.equal((await r("GET", "/photos/" + first.id, b)).mime, "image/jpeg");
  await r("PUT", "/photos/" + first.id + "/saved", b, { saved: true });
  assert.equal((await state(a)).photos.find((p) => p.id === first.id).saved, 1);
});
test("recipient cannot read an anniversary letter before the couple’s local opening date", async (t) => {
  const { r, a, b, state, move } = await fixture(t);
  await r("POST", "/letters", a, {
    title: "봉투",
    body: "잘 자요.",
    opensOn: "2026-11-21",
    request: "l1",
  });
  assert.equal((await state(a)).letters[0].body, "잘 자요.");
  assert.equal((await state(b)).letters[0].body, null);
  move("2026-11-20T15:00:00Z");
  assert.equal((await state(b)).letters[0].body, "잘 자요.");
});
test("daily answers stay private until both have replied, then survive the day rollover", async (t) => {
  const { r, a, b, state, move } = await fixture(t);
  const q = (await state(a)).questions[0];
  assert.equal(q.prompt, (await state(b)).questions[0].prompt);
  await r("PUT", "/answers", a, { day: q.day, answer: "비 오는 날이 좋아요." });
  assert.equal((await state(b)).questions[0].count, 1);
  assert.deepEqual((await state(b)).questions[0].answers, []);
  assert.equal((await state(a)).questions[0].answers.length, 1);
  await r("PUT", "/answers", b, { day: q.day, answer: "저는 맑은 날이요." });
  assert.equal((await state(a)).questions[0].unlocked, true);
  assert.equal((await state(b)).questions[0].answers.length, 2);
  move("2026-11-20T15:01:00Z");
  const history = (await state(b)).questions;
  assert.notEqual(history[0].prompt, q.prompt);
  assert.equal(history[1].answers.length, 2);
  await assert.rejects(
    async () =>
      await r("PUT", "/answers", a, { day: q.day, answer: "어제의 답" }),
    (e) => e.status === 409,
  );
});
test("a missed answer can unlock a past question without changing today's answers", async (t) => {
  const { r, a, b, state, move } = await fixture(t);
  const day = (await state(a)).today;
  await r("PUT", "/answers", a, {
    day,
    answer: "창가에 앉아 음악을 듣는 거예요.",
  });
  move("2026-11-21T15:01:00Z");
  assert.deepEqual(
    (await state(b)).questions.find((q) => q.day === day).answers,
    [],
  );
  await r("PUT", "/answers", b, { day, answer: "함께 걷는 시간이요." });
  const questions = (await state(a)).questions;
  assert.equal(questions.find((q) => q.day === day).answers.length, 2);
  assert.equal(questions[0].count, 0);
  await assert.rejects(
    async () =>
      await r("PUT", "/answers", a, { day: "2026-11-15", answer: "예전" }),
    (e) => e.status === 404,
  );
  await assert.rejects(
    async () =>
      await r("PUT", "/answers", a, { day: "2026-11-23", answer: "미래" }),
    (e) => e.status === 400,
  );
});
test("date logs and individual reviews are shared and scoped to the couple", async (t) => {
  const { r, a, b, state } = await fixture(t);
  const p = await r("POST", "/dates", a, {
    request: "d",
    first: "창가 카페",
    second: "산책",
  });
  await r("PUT", "/dates/" + p.id + "/review", a, {
    again: true,
    note: "좋아요",
  });
  await r("PUT", "/dates/" + p.id + "/review", b, {
    again: false,
    note: "한 번이면 충분",
  });
  await r("PUT", "/dates/" + p.id + "/review", a, {
    again: true,
    note: "푸딩 추천",
  });
  assert.equal((await state(a)).reviews.length, 2);
  assert.ok((await state(b)).reviews.some((v) => v.note === "푸딩 추천"));
});
test("calendar feed and room names survive a server restart", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "behappy-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let svc = createService(join(dir, "room.db"));
  const token = (await svc.handle("POST", "/rooms", null, create)).token;
  await svc.handle("PUT", "/room/home", token, {
    blocks: ["photos", "letter"],
    theme: "moon",
    revision: 0,
  });
  await svc.handle("POST", "/photos", token, { ...shot, request: "first" });
  await svc.handle("POST", "/expressions", token, {
    term: "충전콩",
    meaning: "안아 줘",
    request: "one",
  });
  await svc.close();
  svc = createService(join(dir, "room.db"));
  try {
    const restored = await svc.handle("GET", "/state", token);
    assert.equal(restored.title, create.title);
    assert.deepEqual(restored.home, {
      blocks: ["photos", "letter"],
      theme: "moon",
      revision: 1,
    });
    assert.equal(restored.photos.length, 1);
    assert.equal(restored.expressions[0].term, "충전콩");
  } finally {
    await svc.close();
  }
});

test("dictionary entries are shared within a couple, safe to retry, and protected from stale edits", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const outside = (await r("POST", "/rooms", null, create)).token;
  const word = {
    term: " 충전콩 ",
    meaning: "안아 줘",
    origin: "비 오던 정류장",
    example: "충전콩 할까요?",
    request: "word-1",
  };
  await r("POST", "/expressions", a, word);
  await r("POST", "/expressions", a, word);
  const [entry] = (await state(b)).expressions;
  assert.equal((await state(b)).expressions.length, 1);
  assert.equal(entry.term, "충전콩");
  assert.equal(entry.origin, word.origin);
  assert.equal(entry.author, (await state(a)).me);
  assert.deepEqual((await state(outside)).expressions, []);
  const path = "/expressions/" + entry.id;
  await assert.rejects(
    async () => await r("PUT", path, outside, entry),
    (e) => e.status === 404,
  );
  await r("DELETE", path, outside, { revision: 0 });
  const edited = { ...entry, meaning: "꼭 안아 줘" };
  await r("PUT", path, b, edited);
  await r("PUT", path, b, edited);
  assert.equal((await state(a)).expressions[0].revision, 1);
  await assert.rejects(
    async () => await r("PUT", path, a, entry),
    (e) => e.status === 409,
  );
  await assert.rejects(
    async () => await r("DELETE", path, a, entry),
    (e) => e.status === 409,
  );
  await assert.rejects(
    async () => await r("POST", "/expressions", a, { ...word, term: " " }),
    (e) => e.status === 400,
  );
  await assert.rejects(
    async () =>
      await r("POST", "/expressions", a, { ...word, meaning: "a".repeat(401) }),
    (e) => e.status === 400,
  );
  await r("DELETE", path, b, { revision: 1 });
  assert.deepEqual((await state(a)).expressions, []);
});

test("shared home preserves order, detects overlapping edits and accepts a repeated save", async (t) => {
  const { a, b, state, r } = await fixture(t);
  const start = (await state(a)).home;
  assert.deepEqual(start.blocks.slice(0, 2), ["letter", "photos"]);
  const home = { ...start, theme: "peach", blocks: ["talk", "letter"] };
  await r("PUT", "/room/home", a, home);
  await r("PUT", "/room/home", a, home);
  assert.deepEqual((await state(b)).home, { ...home, revision: 1 });
  await assert.rejects(
    async () => await r("PUT", "/room/home", b, { ...start, blocks: [] }),
    (e) => e.status === 409,
  );
  for (const changes of [
    { theme: "invalid" },
    { blocks: ["letter", "letter"] },
    { blocks: ["not-a-block"] },
  ]) {
    await assert.rejects(
      async () => await r("PUT", "/room/home", a, { ...home, ...changes }),
      (e) => e.status === 400,
    );
  }
  await r("PUT", "/room/home", b, { ...(await state(b)).home, blocks: [] });
  assert.deepEqual((await state(a)).home.blocks, []);
  const newRoom = (await r("POST", "/rooms", null, { ...create, home })).token;
  assert.deepEqual((await state(newRoom)).home.blocks, home.blocks);
});

test("food log is separate from date reviews, retry-safe and couple-only", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const day = (await state(a)).today;
  const input = {
    name: "을지로 노가리집",
    note: "맥주가 시원해요",
    stars: 4,
    day,
    request: "food-1",
  };
  await r("POST", "/foods", a, input);
  await r("POST", "/foods", a, input);
  assert.equal((await state(b)).foods.length, 1);
  assert.equal((await state(b)).foods[0].stars, 4);
  assert.equal((await state(b)).reviews.length, 0);
  for (const bad of [
    { stars: 0 },
    { stars: 6 },
    { name: "" },
    { day: "2999-01-01" },
  ])
    await assert.rejects(
      async () =>
        await r("POST", "/foods", a, { ...input, ...bad, request: "bad" }),
      (e) => e.status === 400,
    );
  const id = (await state(a)).foods[0].id;
  const other = (await r("POST", "/rooms", null, create)).token;
  await assert.rejects(
    async () => await r("DELETE", "/foods/" + id, other),
    (e) => e.status === 404,
  );
  await r("DELETE", "/foods/" + id, b);
  assert.deepEqual((await state(a)).foods, []);
});

test("food and review photos are attachments kept out of the daily feed", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const food = (
    await r("POST", "/photos", a, {
      ...shot,
      kind: "food",
      request: "fp",
    })
  ).id;
  await assert.rejects(
    async () =>
      await r("POST", "/photos", a, { ...shot, kind: "x", request: "bad" }),
    (e) => e.status === 400,
  );
  assert.deepEqual((await state(a)).photos, []);
  const day = (await state(a)).today;
  await r("POST", "/foods", a, {
    name: "노가리집",
    stars: 5,
    day,
    photo: food,
    request: "f",
  });
  assert.equal((await state(b)).foods[0].photo, food);
  assert.equal((await r("GET", "/photos/" + food, b)).mime, "image/jpeg");
  const { id } = await r("POST", "/dates", a, {
    first: "한강 산책",
    request: "d",
  });
  const review = (
    await r("POST", "/photos", b, {
      ...shot,
      kind: "review",
      request: "rp",
    })
  ).id;
  await assert.rejects(
    async () =>
      await r("PUT", "/dates/" + id + "/review", b, {
        again: true,
        stars: 4,
        photo: food,
      }),
    (e) => e.status === 404,
  );
  await r("PUT", "/dates/" + id + "/review", b, {
    again: true,
    stars: 4,
    photo: review,
  });
  assert.equal((await state(a)).reviews[0].photo, review);
  await r("DELETE", "/foods/" + (await state(a)).foods[0].id, a);
  await assert.rejects(
    async () => await r("GET", "/photos/" + food, a),
    (e) => e.status === 404,
  );
});

test("bucket wishes survive hiding the block, are retry-safe and belong to the couple", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const input = { title: "별 보러 가기", request: "wish-1" };
  await r("POST", "/wishes", a, input);
  await r("POST", "/wishes", a, input);
  assert.equal((await state(b)).wishes.length, 1);
  const id = (await state(b)).wishes[0].id;
  await r("PUT", "/wishes/" + id, b, { done: true });
  assert.equal((await state(a)).wishes[0].done, 1);
  await r("PUT", "/room/home", a, { ...(await state(a)).home, blocks: [] });
  assert.equal((await state(a)).wishes.length, 1);
  const other = (await r("POST", "/rooms", null, create)).token;
  assert.deepEqual((await state(other)).wishes, []);
  await assert.rejects(
    async () => await r("PUT", "/wishes/" + id, other, { done: false }),
    (e) => e.status === 404,
  );
});
test("partner activity sends one push to the other member's registered device", async (t) => {
  const sent = [];
  const service = createService(
    ":memory:",
    () => new Date("2026-11-20T03:00:00Z"),
    (m) => sent.push(...m),
  );
  t.after(async () => await service.close());
  const r = service.handle;
  const a = (await r("POST", "/rooms", null, create)).token;
  const b = (
    await r("POST", "/join", null, {
      invite: (await r("GET", "/state", a)).invite,
      name: "이든",
    })
  ).token;
  const device = "ExponentPushToken[aaa]";
  await assert.rejects(
    async () => await r("PUT", "/push-token", a, { token: "nope" }),
    (e) => e.status === 400,
  );
  await r("PUT", "/push-token", a, { token: device });
  await r("POST", "/photos", b, { ...shot, request: "p1" });
  await r("POST", "/photos", b, { ...shot, request: "p1" });
  await r("POST", "/photos", a, { ...shot, request: "p2" });
  assert.deepEqual(
    sent.map((m) => [m.to, m.title, m.data.path]),
    [[device, "이든님이 오늘의 일상을 남겼어요", "/"]],
  );
  sent.length = 0;
  await r("POST", "/letters", b, { body: "잘 자", request: "l1" });
  await r("POST", "/letters", b, { body: "잘 자", request: "l1" });
  assert.deepEqual(
    sent.map((m) => [m.title, m.data.path]),
    [["이든님의 편지가 도착했어요", "/letters"]],
  );
  assert.ok(!sent[0].body.includes("잘 자"));
  sent.length = 0;
  const day = (await r("GET", "/state", b)).today;
  await r("PUT", "/answers", b, { day, answer: "안아 줘" });
  await r("PUT", "/answers", b, { day, answer: "꼭 안아 줘" });
  await r("PUT", "/push-token", b, { token: "ExpoPushToken[bbb]" });
  await r("PUT", "/answers", a, { day, answer: "잘했어" });
  assert.deepEqual(
    sent.map((m) => [m.to, m.title]),
    [
      [device, "이든님이 오늘의 질문에 답했어요"],
      ["ExpoPushToken[bbb]", "두 사람의 답이 열렸어요"],
    ],
  );
  sent.length = 0;
  await r("PUT", "/push-token", b, { token: device });
  await r("PUT", "/push-token", a, { token: null });
  await r("POST", "/photos", a, { ...shot, request: "p3" });
  await r("POST", "/photos", b, { ...shot, request: "p4" });
  assert.deepEqual(
    sent.map((m) => m.to),
    [device],
  );
});
test("upcoming lists 100-day steps, the next anniversary and custom days in date order", () => {
  const list = upcoming("2025-03-01", "2026-11-20", [
    { id: "m1", title: "이든 생일", day: "1999-02-29", yearly: 1 },
    { id: "m2", title: "여행", day: "2026-12-24", yearly: 0 },
    { id: "m3", title: "지난 일", day: "2026-01-01", yearly: 0 },
  ]);
  assert.deepEqual(
    list.map((e) => [e.title, e.date, e.days]),
    [
      ["우리 700일", "2027-01-29", 70],
      ["여행", "2026-12-24", 34],
      ["이든 생일", "2027-02-28", 100],
      ["우리 2주년", "2027-03-01", 101],
      ["우리 800일", "2027-05-09", 170],
    ].sort((a, b) => a[1].localeCompare(b[1])),
  );
  assert.deepEqual(
    upcoming("2026-11-20", "2026-11-20", []).map((e) => e.title),
    ["우리 100일", "우리 200일", "우리 1주년"],
  );
});
test("morning tick reminds both partners once a day and opens scheduled letters", async (t) => {
  const sent = [];
  let now = new Date("2026-06-07T14:00:00Z");
  const service = createService(
    ":memory:",
    () => now,
    (m) => sent.push(...m),
  );
  t.after(async () => await service.close());
  const r = service.handle;
  const a = (
    await r("POST", "/rooms", null, { ...create, since: "2026-03-01" })
  ).token;
  const b = (
    await r("POST", "/join", null, {
      invite: (await r("GET", "/state", a)).invite,
      name: "이든",
    })
  ).token;
  await r("PUT", "/push-token", a, { token: "ExpoPushToken[a]" });
  await r("PUT", "/push-token", b, { token: "ExpoPushToken[b]" });
  await assert.rejects(
    async () =>
      await r("POST", "/marks", a, {
        title: "x",
        day: "2026-01-01",
        yearly: false,
        request: "x",
      }),
    (e) => e.status === 400,
  );
  await r("POST", "/marks", a, {
    title: "크리스마스",
    day: "2026-06-09",
    yearly: false,
    request: "m",
  });
  await r("POST", "/letters", b, {
    title: "봉투",
    body: "100일 축하해",
    opensOn: "2026-06-08",
    request: "l",
  });
  sent.length = 0;
  await service.tick();
  assert.deepEqual(
    sent.map((m) => m.title),
    ["내일은 우리 100일이에요", "내일은 우리 100일이에요"],
  );
  sent.length = 0;
  now = new Date("2026-06-07T23:00:00Z");
  await service.tick();
  assert.equal(sent.length, 0);
  now = new Date("2026-06-08T00:30:00Z");
  await service.tick();
  await service.tick();
  assert.deepEqual(
    sent.map((m) => [m.to, m.title]),
    [
      ["ExpoPushToken[a]", "오늘은 우리 100일이에요"],
      ["ExpoPushToken[b]", "오늘은 우리 100일이에요"],
      ["ExpoPushToken[a]", "내일은 크리스마스예요"],
      ["ExpoPushToken[b]", "내일은 크리스마스예요"],
      ["ExpoPushToken[a]", "기다리던 편지가 열렸어요"],
    ],
  );
  const id = (await r("GET", "/state", b)).marks[0].id;
  await r("DELETE", "/marks/" + id, b);
  assert.deepEqual((await r("GET", "/state", a)).marks, []);
});
test("each partner keeps a birthday and blood type; the partner hears a week ahead", async (t) => {
  const sent = [];
  let now = new Date("2026-06-02T01:00:00Z");
  const service = createService(
    ":memory:",
    () => now,
    (m) => sent.push(...m),
  );
  t.after(async () => await service.close());
  const r = service.handle;
  const a = (
    await r("POST", "/rooms", null, { ...create, since: "2026-03-01" })
  ).token;
  const b = (
    await r("POST", "/join", null, {
      invite: (await r("GET", "/state", a)).invite,
      name: "이든",
    })
  ).token;
  await r("PUT", "/push-token", a, { token: "ExpoPushToken[a]" });
  await r("PUT", "/push-token", b, { token: "ExpoPushToken[b]" });
  for (const bad of [
    { birthday: "2030-01-01", blood: "A" },
    { birthday: "1999-02-30", blood: "A" },
    { birthday: "1999-06-09", blood: "C" },
    { birthday: "1999-06-09", blood: "A+" },
  ])
    await assert.rejects(
      async () => await r("PUT", "/me/profile", b, bad),
      (e) => e.status === 400,
    );
  await r("PUT", "/me/profile", b, { birthday: "1999-06-09", blood: "AB-" });
  const state = await r("GET", "/state", a);
  const eden = state.members.find((m) => m.name === "이든");
  assert.deepEqual([eden.birthday, eden.blood], ["1999-06-09", "AB-"]);
  const cake = state.upcoming.find((e) => e.title === "이든 생일");
  assert.deepEqual([cake.id, cake.date, cake.days], [null, "2026-06-09", 7]);
  sent.length = 0;
  await service.tick();
  assert.deepEqual(
    sent.map((m) => [m.to, m.title]),
    [["ExpoPushToken[a]", "일주일 뒤는 이든님 생일이에요"]],
  );
  await r("PUT", "/me/profile", b, { birthday: "", blood: "" });
  assert.ok(
    !(await r("GET", "/state", a)).upcoming.some(
      (e) => e.title === "이든 생일",
    ),
  );
});
test("anniversaries can be edited, and notes on what a partner likes stay private", async (t) => {
  const service = createService(
    ":memory:",
    () => new Date("2026-06-02T01:00:00Z"),
  );
  t.after(async () => await service.close());
  const r = service.handle;
  const a = (await r("POST", "/rooms", null, create)).token;
  const b = (
    await r("POST", "/join", null, {
      invite: (await r("GET", "/state", a)).invite,
      name: "이든",
    })
  ).token;
  await r("POST", "/marks", a, {
    title: "첫 여행",
    day: "2026-07-01",
    yearly: false,
    request: "m",
  });
  const [mark] = (await r("GET", "/state", b)).marks;
  await r("PUT", "/marks/" + mark.id, b, {
    title: "첫 제주 여행",
    day: "2025-07-02",
    yearly: true,
  });
  assert.deepEqual(
    (await r("GET", "/state", a)).upcoming.find((e) => e.id === mark.id),
    { id: mark.id, title: "첫 제주 여행", date: "2026-07-02", days: 30 },
  );
  await assert.rejects(
    async () =>
      await r("PUT", "/marks/" + mark.id, a, {
        title: "x",
        day: "2025-01-01",
        yearly: false,
      }),
    (e) => e.status === 400,
  );
  await assert.rejects(
    async () =>
      await r("POST", "/likes", a, { text: "x", kind: "car", request: "x" }),
    (e) => e.status === 400,
  );
  const cake = { text: "딸기 케이크", kind: "food", request: "l" };
  await r("POST", "/likes", a, cake);
  await r("POST", "/likes", a, cake);
  const [like] = (await r("GET", "/state", a)).likes;
  assert.equal((await r("GET", "/state", a)).likes.length, 1);
  assert.deepEqual((await r("GET", "/state", b)).likes, []);
  for (const [method, body] of [
    ["PUT", { text: "x", kind: "food" }],
    ["DELETE", {}],
  ])
    await assert.rejects(
      async () => await r(method, "/likes/" + like.id, b, body),
      (e) => e.status === 404,
    );
  await r("PUT", "/likes/" + like.id, a, {
    text: "딸기 생크림 케이크",
    kind: "gift",
    done: true,
  });
  const [edited] = (await r("GET", "/state", a)).likes;
  assert.deepEqual(
    [edited.text, edited.kind, edited.done],
    ["딸기 생크림 케이크", "gift", 1],
  );
  await r("DELETE", "/likes/" + like.id, a, {});
  assert.deepEqual((await r("GET", "/state", a)).likes, []);
});
test("only a separate cycle forecast reaches the partner while shared", async (t) => {
  const service = createService(":memory:");
  t.after(async () => await service.close());
  const r = service.handle;
  const a = (await r("POST", "/rooms", null, create)).token;
  const b = (
    await r("POST", "/join", null, {
      invite: (await r("GET", "/state", a)).invite,
      name: "이든",
    })
  ).token;
  for (const bad of [
    { data: "", share: false },
    { data: "x", share: "yes" },
  ])
    await assert.rejects(
      async () => await r("PUT", "/cycle", a, bad),
      (e) => e.status === 400,
    );
  await r("PUT", "/cycle", a, { data: "bh1.secret", share: false });
  assert.equal((await r("GET", "/state", a)).cycles[0].data, "bh1.secret");
  assert.deepEqual((await r("GET", "/state", b)).cycles, []);
  await r("PUT", "/cycle", a, { data: "bh1.next", share: true });
  assert.deepEqual(
    (await r("GET", "/state", b)).cycles,
    [],
    "legacy writes keep the history private",
  );
  const forecast = JSON.stringify({ next: "2026-12-30" });
  await r("PUT", "/cycle", a, {
    data: "owner history",
    share: true,
    summary: forecast,
  });
  const other = (await r("POST", "/rooms", null, create)).token;
  for (const path of ["/state", "/state/summary"]) {
    const [seen] = (await r("GET", path, b)).cycles;
    assert.deepEqual([seen.data, seen.summary, seen.share], ["", forecast, 1]);
    assert.deepEqual((await r("GET", path, other)).cycles, []);
    assert.equal((await r("GET", path, a)).cycles[0].data, "owner history");
  }
  await r("PUT", "/cycle/summary", a, {
    previous: forecast,
    summary: "new forecast",
  });
  assert.equal((await r("GET", "/state", b)).cycles[0].summary, "new forecast");
  await r("PUT", "/cycle", a, { data: "owner history", share: false });
  await assert.rejects(
    r("PUT", "/cycle/summary", a, {
      previous: "new forecast",
      summary: forecast,
    }),
    { status: 409 },
  );
  assert.deepEqual((await r("GET", "/state/summary", b)).cycles, []);
});
test("streak counts consecutive days both partners answered, keeping yesterday's run until today ends", async (t) => {
  const { a, b, r, state, move } = await fixture(t);
  const answer = async (token) =>
    await r("PUT", "/answers", token, {
      day: (await state(token)).today,
      answer: "응",
    });
  assert.equal((await state(a)).streak, 0);
  await answer(a);
  await answer(b);
  assert.equal((await state(a)).streak, 1);
  move("2026-11-21T03:00:00Z");
  assert.equal((await state(a)).streak, 1);
  await answer(a);
  assert.equal((await state(b)).streak, 1);
  await answer(b);
  assert.equal((await state(b)).streak, 2);
  move("2026-11-23T03:00:00Z");
  assert.equal((await state(a)).streak, 0);
});
test("hearts renew every two seconds and notify once until the sender pauses for thirty seconds", async (t) => {
  const sent = [];
  let now = new Date("2026-11-20T03:00:00Z");
  const service = createService(
    ":memory:",
    () => now,
    (m) => sent.push(...m),
  );
  t.after(async () => await service.close());
  const r = service.handle;
  const a = (await r("POST", "/rooms", null, create)).token;
  const b = (
    await r("POST", "/join", null, {
      invite: (await r("GET", "/state", a)).invite,
      name: "이든",
    })
  ).token;
  await r("PUT", "/push-token", a, { token: "ExpoPushToken[a]" });
  await r("PUT", "/push-token", b, { token: "ExpoPushToken[b]" });
  const nudge = async (token) => await r("POST", "/nudge", token, {});
  const latest = async (token) => (await r("GET", "/state", token)).nudge;
  assert.deepEqual(await nudge(b), {
    ok: true,
    sent: true,
    retryAfterMs: 2000,
  });
  assert.equal((await nudge(b)).sent, false);
  assert.deepEqual(
    sent.map((m) => [m.to, m.title]),
    [["ExpoPushToken[a]", "이든님이 보고 싶대요"]],
  );
  assert.equal(await latest(b), null);
  assert.equal((await nudge(a)).sent, true);
  assert.equal(await latest(b), now.toISOString());
  assert.equal(sent[1].to, "ExpoPushToken[b]");

  now = new Date("2026-11-20T03:00:01.999Z");
  assert.deepEqual(await nudge(b), { ok: true, sent: false, retryAfterMs: 1 });
  assert.equal(await latest(a), "2026-11-20T03:00:00.000Z");
  now = new Date("2026-11-20T03:00:02.000Z");
  assert.equal((await nudge(b)).sent, true);
  assert.equal(await latest(a), now.toISOString());
  now = new Date("2026-11-20T03:00:31.999Z");
  assert.equal((await nudge(b)).sent, true);
  assert.equal(await latest(a), now.toISOString());
  assert.equal(sent.length, 2);
  now = new Date("2026-11-20T03:01:01.999Z");
  assert.equal((await nudge(b)).sent, true);
  assert.equal(await latest(a), now.toISOString());
  assert.equal(sent.length, 3);
  assert.equal(sent[2].to, "ExpoPushToken[a]");
});
test("quiz keeps the partner's picks hidden until both answer an item, then compares guesses", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const pick = async (token, item, self, guess) =>
    await r("PUT", "/quiz", token, { item, self, guess });
  for (const bad of [
    { item: 99, self: 0, guess: 0 },
    { item: 0, self: 9, guess: 0 },
    { item: "constructor", self: 0, guess: 0 },
  ])
    await assert.rejects(
      async () => await r("PUT", "/quiz", a, bad),
      (e) => e.status === 400,
    );
  await pick(a, 0, 1, 2);
  await assert.rejects(
    async () => await pick(a, 0, 0, 0),
    (e) => e.status === 409,
  );
  assert.deepEqual((await state(a)).quiz[0].partner, null);
  assert.equal((await state(b)).quiz[0].waiting, true);
  assert.equal((await state(b)).quiz[0].partner, null);
  await pick(b, 0, 2, 0);
  assert.deepEqual((await state(a)).quiz[0].partner, { self: 2, guess: 0 });
  assert.deepEqual((await state(b)).quiz[0].partner, { self: 1, guess: 2 });
});
test("changing the first-met day moves the day count and anniversaries for both partners", async (t) => {
  const { a, b, r, state } = await fixture(t);
  await assert.rejects(
    async () => await r("PUT", "/room/since", a, { since: "2099-01-01" }),
    (e) => e.status === 400,
  );
  await assert.rejects(
    async () => await r("PUT", "/room/since", a, { since: "2026-02-30" }),
    (e) => e.status === 400,
  );
  await r("PUT", "/room/since", a, { since: "2026-08-14" });
  assert.equal((await state(b)).since, "2026-08-14");
  assert.deepEqual(
    (await state(b)).upcoming.map((e) => [e.title, e.date]),
    [
      ["우리 100일", "2026-11-21"],
      ["우리 200일", "2027-03-01"],
      ["우리 1주년", "2027-08-14"],
    ],
  );
});
test("each partner can rename only themselves, and the new name shows to both", async (t) => {
  const { a, b, r, state } = await fixture(t);
  await assert.rejects(
    async () => await r("PUT", "/me/name", a, { name: " " }),
    (e) => e.status === 400,
  );
  await r("PUT", "/me/name", b, { name: "하린" });
  assert.deepEqual(
    (await state(a)).members.map((m) => m.name),
    ["한결", "하린"],
  );
});
test("'오늘 볼래?' plan: only the partner answers, accepting logs today's date and both sides get pushed", async (t) => {
  const sent = [];
  const service = createService(
    ":memory:",
    () => new Date("2026-11-20T03:00:00Z"),
    (m) => sent.push(...m),
  );
  t.after(async () => await service.close());
  const r = service.handle;
  const a = (await r("POST", "/rooms", null, create)).token;
  const b = (
    await r("POST", "/join", null, {
      invite: (await r("GET", "/state", a)).invite,
      name: "이든",
    })
  ).token;
  await r("PUT", "/push-token", a, { token: "ExpoPushToken[a]" });
  await r("PUT", "/push-token", b, { token: "ExpoPushToken[b]" });
  await r("POST", "/plans", a, {
    first: "석촌호수 산책",
    second: "송리단길 저녁",
    area: "잠실",
    request: "p1",
  });
  await r("POST", "/plans", a, {
    first: "석촌호수 산책",
    second: "송리단길 저녁",
    area: "잠실",
    request: "p1",
  });
  await r("POST", "/plans", a, {
    first: "서울숲 산책",
    second: "",
    area: "성수",
    request: "p2",
  });
  const plans = (await r("GET", "/state", b)).plans;
  assert.deepEqual(
    plans.map((p) => p.status),
    ["pending", "replaced"],
  );
  await assert.rejects(
    async () => await r("PUT", "/plans/" + plans[0].id, a, { accept: true }),
    (e) => e.status === 403,
  );
  await assert.rejects(
    async () => await r("PUT", "/plans/" + plans[1].id, b, { accept: true }),
    (e) => e.status === 409,
  );
  await r("PUT", "/plans/" + plans[0].id, b, { accept: true });
  await assert.rejects(
    async () => await r("PUT", "/plans/" + plans[0].id, b, { accept: true }),
    (e) => e.status === 409,
  );
  assert.deepEqual((await r("GET", "/state", a)).dates, []);
  await assert.rejects(
    async () => await r("PUT", `/plans/${plans[0].id}/done`, a, {}),
    (e) => e.status === 400,
  );
  const done = await r("PUT", `/plans/${plans[0].id}/done`, a, { went: true });
  await assert.rejects(
    async () => await r("PUT", `/plans/${plans[0].id}/done`, b, { went: true }),
    (e) => e.status === 409,
  );
  const dates = (await r("GET", "/state", a)).dates;
  assert.deepEqual(
    dates.map((d) => [d.id, d.first, d.area]),
    [[done.dateId, "서울숲 산책", "성수"]],
  );
  assert.deepEqual(
    sent.map((m) => [m.to, m.title]),
    [
      ["ExpoPushToken[b]", "한결님이 오늘 보자고 해요"],
      ["ExpoPushToken[b]", "한결님이 오늘 보자고 해요"],
      ["ExpoPushToken[a]", "이든님이 좋대요"],
      ["ExpoPushToken[b]", "한결님이 데이트를 기록했어요"],
    ],
  );
});
test("the first morning of a month tells both partners last month's recap is ready", async (t) => {
  const sent = [];
  let now = new Date("2026-11-30T03:00:00Z");
  const service = createService(
    ":memory:",
    () => now,
    (m) => sent.push(...m),
  );
  t.after(async () => await service.close());
  const r = service.handle;
  const a = (
    await r("POST", "/rooms", null, { ...create, since: "2026-11-01" })
  ).token;
  await r("PUT", "/push-token", a, { token: "ExpoPushToken[a]" });
  await service.tick();
  assert.ok(!sent.some((m) => m.data.path === "/recap"));
  now = new Date("2026-12-01T00:30:00Z");
  await service.tick();
  assert.deepEqual(
    sent.filter((m) => m.data.path === "/recap").map((m) => m.title),
    ["지난달 돌아보기가 준비됐어요"],
  );
});
test("a planned course is shared with the partner, both can edit it, and stale edits are refused", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const course = {
    title: "잠실 하루",
    day: "2026-11-28",
    area: "잠실",
    stops: [
      { time: "13:00", place: "송리단길 점심", note: "" },
      { time: "15:00", place: "잠실 근처 볼링장", note: "진 사람이 음료" },
    ],
  };
  for (const bad of [
    { ...course, day: "2026-11-01" },
    { ...course, stops: [] },
    { ...course, stops: [{ time: "25:00", place: "x" }] },
  ])
    await assert.rejects(
      async () => await r("POST", "/itineraries", a, { ...bad, request: "x" }),
      (e) => e.status === 400,
    );
  await r("POST", "/itineraries", a, { ...course, request: "i1" });
  await r("POST", "/itineraries", a, { ...course, request: "i1" });
  const [plan] = (await state(b)).itineraries;
  assert.deepEqual(
    plan.stops.map((s) => s.place),
    ["송리단길 점심", "잠실 근처 볼링장"],
  );
  await r("PUT", "/itineraries/" + plan.id, b, {
    ...course,
    title: "잠실 데이트",
    revision: 0,
  });
  assert.equal((await state(a)).itineraries[0].title, "잠실 데이트");
  // Each save leaves who changed what, newest first.
  await r("PUT", "/itineraries/" + plan.id, a, {
    ...course,
    title: "잠실 데이트",
    stops: [
      { time: "12:30", place: "송리단길 점심", note: "" },
      { time: "15:00", place: "석촌호수", note: "진 사람이 음료" },
      { time: "18:00", place: "야경", note: "" },
    ],
    revision: 1,
  });
  const log = (await state(b)).itineraries[0].log;
  assert.deepEqual(
    log.map((l) => l.note),
    [
      "1번째 시간 → 12:30, 2번째 장소 → 석촌호수, 3번째 장소 추가 → 야경",
      "제목 → 잠실 데이트",
      "코스를 만들었어요",
    ],
  );
  assert.equal(log[1].author, (await state(b)).me);
  await assert.rejects(
    async () =>
      await r("PUT", "/itineraries/" + plan.id, a, { ...course, revision: 0 }),
    (e) => e.status === 409,
  );
  await r("DELETE", "/itineraries/" + plan.id, a, { revision: 2 });
  assert.deepEqual((await state(b)).itineraries, []);
});
test("each course summary keeps its own five latest edits, including same-time saves", async (t) => {
  const { a, b, r } = await fixture(t);
  const day = (await r("GET", "/state", a)).today;
  const course = { day, title: "산책", stops: [{ place: "공원" }] };
  const ids = [];
  for (const request of ["forest", "river"]) {
    const { id } = await r("POST", "/itineraries", a, { ...course, request });
    ids.push(id);
    for (let revision = 0; revision < 7; revision++)
      await r("PUT", "/itineraries/" + id, b, {
        ...course,
        title: request + revision,
        revision,
      });
  }
  for (const path of ["/state", "/state/summary"]) {
    const snapshot = await r("GET", path, b);
    for (const id of ids) {
      const summary = snapshot.itineraries.find((item) => item.id === id);
      const detail = await r("GET", "/itineraries/" + id, b);
      assert.equal(summary.log.length, 5);
      assert.deepEqual(
        summary.log,
        detail.course.log.map((row) => ({ ...row })),
      );
    }
  }
});
test("date reviews keep a 1-5 star rating per partner", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const { id } = await r("POST", "/dates", a, {
    first: "송리단길 저녁",
    request: "d",
  });
  await assert.rejects(
    async () =>
      await r("PUT", `/dates/${id}/review`, a, { again: true, stars: 6 }),
    (e) => e.status === 400,
  );
  await r("PUT", `/dates/${id}/review`, a, {
    again: true,
    stars: 5,
    note: "또 가자",
  });
  await r("PUT", `/dates/${id}/review`, b, { again: false, stars: 3 });
  assert.deepEqual((await state(b)).reviews.map((v) => v.stars).sort(), [3, 5]);
});
test("the dev-only partner token exists only in dev mode and opens the partner's own view", async (t) => {
  const { a, r } = await fixture(t);
  await assert.rejects(
    async () => await r("POST", "/dev/partner-token", a, {}),
    (e) => e.status === 404,
  );
  const dev = createService(":memory:", undefined, undefined, true);
  t.after(async () => await dev.close());
  const x = (await dev.handle("POST", "/rooms", null, create)).token;
  await assert.rejects(
    async () => await dev.handle("POST", "/dev/partner-token", x, {}),
    (e) => e.status === 404,
  );
  await dev.handle("POST", "/join", null, {
    invite: (await dev.handle("GET", "/state", x)).invite,
    name: "이든",
  });
  const { token } = await dev.handle("POST", "/dev/partner-token", x, {});
  const view = await dev.handle("GET", "/state", token);
  assert.equal(view.members.find((m) => m.id === view.me).name, "이든");
});
test("record search matches every word across kinds, ignores spacing and case, newest first", async (t) => {
  const { a, b, r, state } = await fixture(t);
  await r("POST", "/photos", a, {
    ...shot,
    caption: "석촌호수 산책",
    place: "잠실",
    request: "p",
  });
  const { id } = await r("POST", "/dates", b, {
    first: "송리단길 저녁",
    area: "잠실",
    request: "d",
  });
  await r("PUT", `/dates/${id}/review`, a, {
    again: true,
    stars: 4,
    note: "파스타 최고",
  });
  await r("POST", "/foods", b, {
    name: "잠실 파스타집",
    note: "크림 파스타",
    stars: 5,
    day: (await state(a)).today,
    request: "f",
  });
  await r("POST", "/expressions", a, {
    term: "충전콩",
    meaning: "꼭 안아 달라는 신호",
    request: "e",
  });
  const s = await state(a);
  assert.deepEqual(
    searchRecords(s, "잠실")
      .map((h) => h.kind)
      .sort(),
    ["데이트", "맛집", "사진"],
  );
  assert.deepEqual(
    searchRecords(s, "파스타")
      .map((h) => h.kind)
      .sort(),
    ["데이트", "맛집"],
  );
  assert.deepEqual(
    searchRecords(s, "크림").map((h) => h.text),
    ["잠실 파스타집: 크림 파스타"],
  );
  assert.deepEqual(
    searchRecords(s, "석촌 호수").map((h) => h.kind),
    ["사진"],
  );
  assert.deepEqual(searchRecords(s, "충전콩 신호")[0].route, {
    pathname: "/dictionary",
  });
  assert.deepEqual(
    searchRecords(s, "잠실 파스타")
      .map((h) => h.kind)
      .sort(),
    ["데이트", "맛집"],
  );
  assert.deepEqual(searchRecords(s, "   "), []);
});
test("an accepted plan stays open across days, nudges the next morning, and 'missed' logs nothing", async (t) => {
  const sent = [];
  let now = new Date("2026-11-20T03:00:00Z");
  const service = createService(
    ":memory:",
    () => now,
    (m) => sent.push(...m),
  );
  t.after(async () => await service.close());
  const r = service.handle;
  const a = (await r("POST", "/rooms", null, create)).token;
  const b = (
    await r("POST", "/join", null, {
      invite: (await r("GET", "/state", a)).invite,
      name: "이든",
    })
  ).token;
  await r("PUT", "/push-token", a, { token: "ExpoPushToken[a]" });
  await service.tick();
  await r("POST", "/plans", a, { first: "서울숲", request: "p" });
  const [plan] = (await r("GET", "/state", b)).plans;
  await r("PUT", "/plans/" + plan.id, b, { accept: true });
  now = new Date("2026-11-21T03:00:00Z");
  sent.length = 0;
  await service.tick();
  assert.ok(sent.some((m) => m.title === "어제 데이트는 어땠어요?"));
  assert.deepEqual(
    (await r("GET", "/state", a)).plans.map((p) => [p.day, p.status]),
    [["2026-11-20", "accepted"]],
  );
  await r("PUT", `/plans/${plan.id}/done`, b, { went: false });
  const s = await r("GET", "/state", a);
  assert.deepEqual([s.plans, s.dates], [[], []]);
});
test("either partner can fix or delete a date record, and deleting drops its reviews", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const { id } = await r("POST", "/dates", a, {
    first: "광안리",
    area: "부산",
    request: "d",
  });
  await r("PUT", `/dates/${id}/review`, a, { again: true, stars: 5 });
  await assert.rejects(
    async () =>
      await r("PUT", "/dates/" + id, b, { first: "x", day: "2099-01-01" }),
    (e) => e.status === 400,
  );
  await r("PUT", "/dates/" + id, b, {
    first: "뚝섬한강공원",
    second: "",
    area: "성수",
    day: "2026-11-19",
  });
  assert.deepEqual(
    (await state(a)).dates.map((d) => [d.first, d.area, d.day]),
    [["뚝섬한강공원", "성수", "2026-11-19"]],
  );
  await r("DELETE", "/dates/" + id, b);
  assert.deepEqual(
    [(await state(a)).dates, (await state(a)).reviews],
    [[], []],
  );
});

test("a nearby course strings real places together and refuses bad input", async () => {
  const places = {
    AT4: [{ place_name: "석촌호수", distance: "300", place_url: "u1" }],
    CT1: [],
    FD6: [{ place_name: "송리단길 파스타", distance: "500", place_url: "u2" }],
    CE7: [{ place_name: "호수뷰 카페", distance: "200", place_url: "u3" }],
  };
  const calls = [];
  const fake = async (url, init) => {
    calls.push(init.headers.Authorization);
    const code = new URL(url).searchParams.get("category_group_code");
    return { ok: true, json: async () => ({ documents: places[code] }) };
  };
  const course = await nearbyCourse(37.51, 127.1, "k", fake, () => 0);
  assert.equal(course.first, "석촌호수 구경하기");
  assert.equal(
    course.second,
    "송리단길 파스타에서 밥 먹고 호수뷰 카페에서 커피",
  );
  assert.deepEqual(
    course.places.map((p) => p.kind + " " + p.name + " " + p.distance),
    ["볼거리 석촌호수 300", "맛집 송리단길 파스타 500", "카페 호수뷰 카페 200"],
  );
  assert.ok(calls.every((h) => h === "KakaoAK k"));
  const cafeOnly = async (url) => ({
    ok: true,
    json: async () => ({
      documents:
        new URL(url).searchParams.get("category_group_code") === "CE7"
          ? places.CE7
          : [],
    }),
  });
  assert.deepEqual(
    [(await nearbyCourse(37.5, 127, "k", cafeOnly, () => 0)).first],
    ["호수뷰 카페에서 커피"],
  );
  const none = async () => ({
    ok: true,
    json: async () => ({ documents: [] }),
  });
  for (const [args, status] of [
    [[NaN, 127, "k", fake], 400],
    [[37.5, 127, "", fake], 503],
    [[37.5, 127, "k", none], 404],
    [[37.5, 127, "k", async () => ({ ok: false })], 502],
  ])
    await assert.rejects(nearbyCourse(...args), (e) => e.status === status);
});

test("place search returns real places, biased to the chosen area when given", async () => {
  let asked;
  const fake = async (url) => {
    asked = new URL(url).searchParams;
    return {
      ok: true,
      json: async () => ({
        documents: [
          {
            place_name: "송리단길 파스타",
            category_name: "음식점 > 양식 > 이탈리안",
            category_group_name: "음식점",
            road_address_name: "서울 송파구 백제고분로 1",
            address_name: "서울 송파구 송파동 1",
            phone: "02-412-0000",
            place_url: "u",
          },
        ],
      }),
    };
  };
  const [hit] = await searchPlaces(
    " 잠실 파스타 ",
    { lat: 37.5, lng: 127.1 },
    "k",
    fake,
  );
  assert.deepEqual(hit, {
    name: "송리단길 파스타",
    kind: "이탈리안",
    address: "서울 송파구 백제고분로 1",
    phone: "02-412-0000",
    url: "u",
    lat: NaN,
    lng: NaN,
  });
  assert.equal(asked.get("query"), "잠실 파스타");
  assert.equal(asked.get("x"), "127.1");
  await searchPlaces("카페", { lat: NaN, lng: NaN }, "k", fake);
  assert.equal(asked.get("x"), null);
  for (const [q, key, status] of [
    ["", "k", 400],
    ["a".repeat(51), "k", 400],
    ["카페", "", 503],
  ])
    await assert.rejects(
      searchPlaces(q, null, key, fake),
      (e) => e.status === status,
    );
});

test("a daily record groups photos, may be written for a past day, never a future one", async (t) => {
  const sent = [];
  const service = createService(
    ":memory:",
    () => new Date("2026-11-24T03:00:00Z"),
    (m) => sent.push(m),
  );
  t.after(async () => await service.close());
  const r = service.handle;
  const a = (await r("POST", "/rooms", null, create)).token;
  const invite = (await r("GET", "/state", a)).invite;
  const b = (await r("POST", "/join", null, { invite, name: "이든" })).token;
  await r("PUT", "/push-token", b, { token: "ExponentPushToken[bbb]" });
  const before = sent.length;
  for (const n of [1, 2, 3])
    await r("POST", "/photos", a, {
      ...shot,
      day: "2026-11-20",
      post: "p1",
      caption: "성수 산책",
      request: "r" + n,
    });
  await r("POST", "/photos", a, { ...shot, request: "today" });
  const photos = (await r("GET", "/state", b)).photos;
  const past = photos.filter((p) => p.day === "2026-11-20");
  assert.equal(past.length, 3);
  assert.ok(past.every((p) => p.post === "p1" && p.caption === "성수 산책"));
  const alone = photos.find((p) => p.day !== "2026-11-20");
  assert.equal(alone.post, alone.id);
  assert.equal(sent.length - before, 2, "one push per record");
  await assert.rejects(
    async () =>
      await r("POST", "/photos", a, {
        ...shot,
        day: "2026-11-25",
        request: "future",
      }),
    (e) => e.status === 400,
  );
});

test("a letter can carry a title, and only its writer can rewrite or delete it", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const opens = "2026-12-25";
  await r("POST", "/letters", a, {
    body: "메리 크리스마스",
    opensOn: opens,
    title: "첫 크리스마스",
    request: "x",
  });
  const sealed = (await state(b)).letters[0];
  assert.equal(sealed.title, "첫 크리스마스");
  assert.equal(sealed.body, null, "title shows, body stays sealed");
  await assert.rejects(
    async () =>
      await r("PUT", "/letters/" + sealed.id, b, { body: "가로채기" }),
    (e) => e.status === 404,
  );
  await r("PUT", "/letters/" + sealed.id, a, {
    body: "다시 쓴 편지",
    title: "우리 첫 겨울",
  });
  const mine = (await state(a)).letters[0];
  assert.deepEqual(
    [mine.body, mine.title, mine.opensOn],
    ["다시 쓴 편지", "우리 첫 겨울", opens],
  );
  await assert.rejects(
    async () =>
      await r("PUT", "/letters/" + sealed.id, a, {
        body: "x",
        opensOn: "2020-01-01",
      }),
    (e) => e.status === 400,
  );
  await assert.rejects(
    async () => await r("DELETE", "/letters/" + sealed.id, b),
    (e) => e.status === 404,
  );
  await r("DELETE", "/letters/" + sealed.id, a);
  assert.deepEqual((await state(b)).letters, []);
});

test("meeting halfway shares a neighbourhood centre and forgets after an hour", async (t) => {
  const { a, b, r, state, move } = await fixture(t);
  const meet = async (token, at) => await r("PUT", "/meet", token, at);
  await assert.rejects(
    async () => await meet(a, { lat: 91, lng: 0 }),
    (e) => e.status === 400,
  );
  assert.deepEqual(await meet(a, { lat: 37.5, lng: 127.0 }), { mid: null });
  assert.equal((await state(b)).meet.partnerAsked, true);
  assert.equal((await state(a)).meet.mid, null);
  const { mid } = await meet(b, { lat: 37.6034, lng: 127.2067 });
  assert.deepEqual(
    [mid.lat.toFixed(2), mid.lng.toFixed(2)],
    ["37.54", "127.10"],
  );
  assert.deepEqual((await state(a)).meet.mid, mid);
  assert.deepEqual((await meet(b, { lat: 37.6041, lng: 127.2061 })).mid, mid);
  assert.equal(
    (await state(b)).meet.partnerAsked,
    false,
    "answered once I share",
  );
  assert.equal(
    "lat" in (await state(a)).meet,
    false,
    "no raw partner position",
  );
  move("2026-11-20T16:01:00Z");
  assert.deepEqual((await state(a)).meet, { mid: null, partnerAsked: false });
});

test("a letter can wait for a place or a hard day, and only the partner can open it there", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const cafe = { lat: 37.5563, lng: 126.9236 };
  await r("POST", "/letters", a, {
    body: "여기서 처음 만났지",
    title: "그 카페",
    lock: "place",
    place: "연남 카페",
    ...cafe,
    request: "p",
  });
  await r("POST", "/letters", a, {
    title: "봉투",
    body: "힘내",
    lock: "hard",
    request: "h",
  });
  const [hard, place] = (await state(b)).letters;
  assert.deepEqual(
    [place.lock, place.place, place.body, hard.lock, hard.body],
    ["place", "연남 카페", null, "hard", null],
    "condition shows, body stays sealed",
  );
  assert.equal((await state(a)).letters[1].body, "여기서 처음 만났지");
  const open = async (token, id, at) =>
    await r("POST", `/letters/${id}/open`, token, at);
  await assert.rejects(
    async () => await open(a, place.id, cafe),
    (e) => e.status === 404,
  );
  // One metre on either side of the 100 m boundary.
  const northOfCafe = (metres) => ({
    lat: cafe.lat + (metres / 6_371_000) * (180 / Math.PI),
    lng: cafe.lng,
  });
  await assert.rejects(
    async () => await open(b, place.id, northOfCafe(101)),
    (e) => e.status === 403,
  );
  assert.equal((await state(b)).letters[1].body, null);
  await open(b, place.id, northOfCafe(99));
  await open(b, hard.id, {});
  const [h2, p2] = (await state(b)).letters;
  assert.deepEqual([p2.body, h2.body], ["여기서 처음 만났지", "힘내"]);
  assert.ok(p2.openedAt);
  await assert.rejects(
    async () =>
      await r("POST", "/letters", a, {
        body: "x",
        lock: "place",
        request: "bad",
      }),
    (e) => e.status === 400,
  );
});

test("a received letter stays unread until its reader opens it", async (t) => {
  const { a, b, r, state } = await fixture(t);
  await r("POST", "/letters", a, { body: "잘 자", request: "u" });
  await r("POST", "/letters", a, {
    title: "봉투",
    body: "나중에",
    opensOn: "2026-12-25",
    request: "later",
  });
  const [later, now] = (await state(b)).letters;
  assert.equal(now.readAt, null);
  const read = async (token, id) =>
    await r("POST", `/letters/${id}/read`, token, {});
  await assert.rejects(
    async () => await read(a, now.id),
    (e) => e.status === 404,
  );
  await assert.rejects(
    async () => await read(b, later.id),
    (e) => e.status === 404,
    "sealed",
  );
  await read(b, now.id);
  const first = (await state(b)).letters[1].readAt;
  assert.ok(first);
  await read(b, now.id);
  assert.equal((await state(b)).letters[1].readAt, first, "first read is kept");
});

test("year-ago picks the closest past year with a photo or an opened letter that day", () => {
  const base = { today: "2026-11-25", photos: [], letters: [] };
  assert.equal(yearAgo(base), null);
  const data = {
    ...base,
    photos: [{ day: "2024-11-25" }, { day: "2025-11-24" }],
    letters: [
      { opensOn: "2025-11-25", body: null },
      { opensOn: "2024-11-25", body: "그날" },
    ],
  };
  const found = yearAgo(data);
  assert.deepEqual(
    [found.back, found.day, found.photos.length, found.letters.length],
    [2, "2024-11-25", 1, 1],
    "a sealed letter a year ago does not count",
  );
});

test("a handwritten letter keeps its strokes apart from state and sealed until it opens", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const strokes = [
    [
      [0.1, 0.1, 0],
      [0.2, 0.15, 40],
    ],
    [[0.5, 0.5, 900]],
  ];
  await r("POST", "/letters", a, { body: "", strokes, request: "h" });
  await r("POST", "/letters", a, {
    title: "봉투",
    body: "",
    strokes,
    opensOn: "2026-12-25",
    request: "later",
  });
  const [later, now] = (await state(b)).letters;
  assert.equal(now.hand, 1);
  assert.equal("strokes" in now, false, "state stays light");
  const read = async (token, id) =>
    await r("GET", `/letters/${id}/strokes`, token);
  // Bare point lists come back as ink, medium strokes.
  const styled = strokes.map((p) => ({ c: "ink", w: 2, p }));
  assert.deepEqual((await read(b, now.id)).strokes, styled);
  assert.deepEqual(
    (await read(a, later.id)).strokes,
    styled,
    "the writer sees it",
  );
  await r("POST", "/letters", a, {
    body: "",
    strokes: [{ c: "heart", w: 3, p: strokes[0] }],
    request: "pen",
  });
  assert.deepEqual(
    (await read(b, (await state(b)).letters[0].id)).strokes[0].c,
    "heart",
  );
  assert.equal((await state(b)).letters[0].paper, "plain");
  await r("POST", "/letters", a, {
    body: "",
    strokes,
    paper: "grid",
    request: "grid",
  });
  assert.equal((await state(b)).letters[0].paper, "grid");
  await assert.rejects(
    async () =>
      await r("POST", "/letters", a, {
        body: "",
        strokes,
        paper: "gold",
        request: "bad-paper",
      }),
    (e) => e.status === 400,
  );
  await assert.rejects(
    async () =>
      await r("POST", "/letters", a, {
        body: "",
        strokes: [{ c: "gold", w: 2, p: strokes[0] }],
        request: "gold",
      }),
    (e) => e.status === 400,
  );
  await assert.rejects(
    async () => await read(b, later.id),
    (e) => e.status === 404,
  );
  await assert.rejects(
    async () => await r("POST", "/letters", a, { body: "", request: "empty" }),
    (e) => e.status === 400,
  );
  await assert.rejects(
    async () =>
      await r("POST", "/letters", a, {
        body: "",
        strokes: [[["x", 0, 0]]],
        request: "bad",
      }),
    (e) => e.status === 400,
  );
});

test("a letter that stays sealed needs a title; a letter read right away does not", async (t) => {
  const { a, r } = await fixture(t);
  const send = async (extra, request) =>
    await r("POST", "/letters", a, { body: "안녕", request, ...extra });
  await send({}, "now");
  for (const [extra, request] of [
    [{ opensOn: "2026-12-25" }, "dated"],
    [{ lock: "hard" }, "hard"],
  ])
    await assert.rejects(
      async () => await send(extra, request),
      (e) => e.status === 400,
    );
  await send({ lock: "hard", title: "힘든 날" }, "hard-ok");
});

test("a reply hangs on a letter its writer can read", async (t) => {
  const { a, b, r, state } = await fixture(t);
  await r("POST", "/letters", a, { body: "잘 자", request: "first" });
  await r("POST", "/letters", a, {
    body: "나중에",
    title: "크리스마스",
    opensOn: "2026-12-25",
    request: "later",
  });
  const [later, first] = (await state(b)).letters;
  const reply = async (extra, request) =>
    await r("POST", "/letters", b, { body: "너도", request, ...extra });
  await reply({ replyTo: first.id }, "re");
  assert.equal((await state(a)).letters[0].replyTo, first.id);
  await assert.rejects(
    async () => await reply({ replyTo: later.id }, "sealed"),
    (e) => e.status === 404,
  );
  await assert.rejects(
    async () => await reply({ replyTo: "nope" }, "missing"),
    (e) => e.status === 404,
  );
});

test("the eraser cuts only what it touches", () => {
  const pen = (p) => ({ c: "green", w: 3, p });
  const line = pen([0, 0.1, 0.2, 0.3, 0.4].map((x, i) => [x, 0.5, i * 10]));
  assert.deepEqual(rub([line], 0.9, 0.9, 0.05), [line], "far away: untouched");
  const [left, right] = rub([line], 0.2, 0.5, 0.05);
  // Only the part within 0.05 of x=0.2 goes; both ends and the pen stay.
  assert.deepEqual([left.p[0], right.p.at(-1)], [line.p[0], line.p[4]]);
  assert.deepEqual([left.c, left.w, right.c], ["green", 3, "green"]);
  assert.ok(left.p.at(-1)[0] < 0.15 && left.p.at(-1)[0] > 0.12);
  assert.ok(right.p[0][0] > 0.25 && right.p[0][0] < 0.28);
  // A long segment that only passes through the eraser splits into two lines
  // that end at the eraser's edge.
  const [a, b] = rub(
    [
      pen([
        [0, 0.5, 0],
        [1, 0.5, 10],
      ]),
    ],
    0.5,
    0.5,
    0.05,
  );
  assert.ok(a.p.length > 1 && b.p.length > 1);
  assert.ok(a.p.at(-1)[0] > 0.43 && a.p.at(-1)[0] <= 0.451);
  assert.ok(b.p[0][0] >= 0.549 && b.p[0][0] < 0.57);
});

test("region search returns neighbourhoods with their centre", async () => {
  const fake = async () => ({
    ok: true,
    json: async () => ({
      documents: [
        { address_name: "서울 마포구 망원동", x: "126.9", y: "37.55" },
      ],
    }),
  });
  assert.deepEqual(await searchRegions(" 망원동 ", "k", fake), [
    { name: "망원동", address: "서울 마포구 망원동", lat: 37.55, lng: 126.9 },
  ]);
  await assert.rejects(searchRegions("", "k", fake), (e) => e.status === 400);
  await assert.rejects(
    searchRegions("망원", "", fake),
    (e) => e.status === 503,
  );
});

test("only the sharer can rewrite or delete a daily record, photos and all", async (t) => {
  const { a, b, r, state } = await fixture(t);
  for (const n of [1, 2])
    await r("POST", "/photos", a, {
      ...shot,
      post: "p",
      caption: "첫 줄",
      request: "p" + n,
    });
  await r("POST", "/photos", a, { ...shot, request: "old" });
  const single = (await state(a)).photos.find((p) => p.post !== "p");
  await assert.rejects(
    async () => await r("PUT", "/posts/p", b, { caption: "x" }),
    (e) => e.status === 404,
  );
  await r("PUT", "/posts/p", a, { caption: "고친 줄", place: "망원" });
  assert.ok(
    (await state(b)).photos
      .filter((p) => p.post === "p")
      .every((p) => p.caption === "고친 줄" && p.place === "망원"),
  );
  await assert.rejects(
    async () => await r("DELETE", "/posts/p", b),
    (e) => e.status === 404,
  );
  await r("DELETE", "/posts/p", a);
  await r("DELETE", "/posts/" + single.id, a);
  assert.deepEqual((await state(b)).photos, []);
});

test("a letter's photo stays hidden with its body until the letter opens", async (t) => {
  const { a, b, r, state } = await fixture(t);
  const photo = (
    await r("POST", "/photos", a, {
      ...shot,
      kind: "letter",
      request: "lp",
    })
  ).id;
  await r("POST", "/letters", a, {
    body: "열어 봐",
    title: "선물",
    photo,
    opensOn: "2026-12-25",
    request: "l",
  });
  await r("POST", "/letters", a, {
    body: "오늘 고마워",
    title: "밤 인사",
    photo,
    request: "n",
  });
  const [night, sealed] = [...(await state(b)).letters].sort((x, y) =>
    x.opensOn.localeCompare(y.opensOn),
  );
  assert.deepEqual([night.title, night.photo], ["밤 인사", photo]);
  assert.deepEqual(
    [sealed.title, sealed.photo, sealed.body],
    ["선물", null, null],
  );
  assert.equal(
    (await state(a)).letters.find((l) => l.id === sealed.id).photo,
    photo,
  );
  assert.deepEqual(
    (await state(a)).photos,
    [],
    "letter photos stay out of the daily feed",
  );
  await r("PUT", "/letters/" + night.id, a, {
    body: "오늘 고마워",
    photo: null,
  });
  assert.equal(
    (await state(b)).letters.find((l) => l.id === night.id).photo,
    null,
  );
});

test("retrying a recovered scheduled draft after its opening date keeps the original letter", async (t) => {
  const { a, b, r, state, move } = await fixture(t);
  const letter = {
    request: "persisted-draft-request",
    body: "오늘도 고마워요.",
    title: "토요일에 열어 주세요",
    opensOn: "2026-11-21",
  };
  assert.deepEqual(await r("POST", "/letters", a, letter), { ok: true });
  assert.equal((await state(b)).letters[0].body, null);
  move("2026-11-22T05:00:00Z");
  assert.deepEqual(await r("POST", "/letters", a, letter), { ok: true });
  assert.equal((await state(b)).letters.length, 1);
  assert.equal((await state(b)).letters[0].body, letter.body);
  await assert.rejects(
    async () => await r("POST", "/letters", b, letter),
    (e) => e.status === 400,
  );
});

test("letter stickers belong to the recipient, open with the letter and keep the selected dictionary wording", async (t) => {
  const { a, b, r, state, move } = await fixture(t);
  const { token: other } = await r("POST", "/rooms", null, create);
  await r("POST", "/letters", a, {
    body: "오늘 내 얘기 들어줘서 고마워.",
    title: "고마워",
    opensOn: "2026-11-21",
    request: "sticker-letter",
  });
  const [letter] = (await state(a)).letters;
  const path = "/letters/" + letter.id + "/sticker";
  const sticker = "안아 주고 싶어";
  await assert.rejects(r("PUT", path, b, { sticker }), { status: 404 });
  move("2026-11-21T03:00:00Z");
  for (const viewer of [a, other])
    await assert.rejects(r("PUT", path, viewer, { sticker }), { status: 404 });
  await r("PUT", path, b, { sticker });
  await r("PUT", path, b, { sticker });
  assert.equal((await state(a)).letters[0].sticker, sticker);
  await r("POST", "/expressions", b, {
    term: "충전콩",
    meaning: "안아줘",
    request: "word",
  });
  const [word] = (await state(b)).expressions;
  await r("PUT", path, b, { expression: word.id });
  await r("DELETE", "/expressions/" + word.id, b, { revision: word.revision });
  assert.equal((await state(a)).letters[0].sticker, "충전콩");
  await assert.rejects(r("PUT", path, b, { expression: word.id }), {
    status: 404,
  });
  await r("PUT", path, b, { sticker: "" });
  assert.equal((await state(a)).letters[0].sticker, "");
});

test("conditional home responses follow identities, private edits, midnight and location expiry", async (t) => {
  const { r, a, b, move } = await fixture(t);
  const home = (token, tag) =>
    r("GET", "/state/summary", token, {}, { build: "test", ifNoneMatch: tag });
  const first = await home(a);
  assert.equal((await home(a, first.tag)).state, null);
  const partner = await home(b, first.tag);
  assert.ok(partner.state);
  await r("POST", "/likes", a, {
    text: "secret",
    kind: "gift",
    request: "private",
  });
  assert.ok((await home(a, first.tag)).state);
  assert.equal((await home(b, partner.tag)).state, null);
  const midnight = await home(b);
  move("2026-11-20T15:00:00Z");
  assert.notEqual(
    (await home(b, midnight.tag)).state.today,
    midnight.state.today,
  );
  await r("PUT", "/meet", a, { lat: 37, lng: 127 });
  const asked = await home(b);
  assert.equal(asked.state.meet.partnerAsked, true);
  move("2026-11-20T16:00:01Z");
  assert.equal((await home(b, asked.tag)).state.meet.partnerAsked, false);
  const code = (await r("POST", "/me/recovery", b)).code;
  await r("POST", "/recover", null, { code });
  await assert.rejects(home(b, asked.tag), { status: 401 });
});
