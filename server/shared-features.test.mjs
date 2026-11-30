import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { createService } from "./service.mjs";
import { sqliteStore } from "./store-sqlite.mjs";

async function pair(t, store = sqliteStore(":memory:")) {
  let now = new Date("2026-11-26T04:00:00Z");
  const s = createService(store, () => now);
  t.after(() => s.close());
  const r = s.handle;
  const { token: a } = await r("POST", "/rooms", null, {
    name: "준",
    since: "2025-01-01",
  });
  const { invite, today } = await r("GET", "/state", a);
  const { token: b } = await r("POST", "/join", null, { name: "미주", invite });
  return {
    r,
    a,
    b,
    today,
    store,
    s,
    advance: (ms) => {
      now = new Date(+now + ms);
    },
  };
}

test("private letter files, thumbnails and bookmarks follow the letter's opening date", async (t) => {
  const { r, a, b, today, advance } = await pair(t);
  const image = (
    await sharp({
      create: { width: 500, height: 400, channels: 3, background: "green" },
    })
      .png()
      .toBuffer()
  ).toString("base64");
  const { id } = await r("POST", "/photos", a, {
    kind: "letter",
    image,
    request: "p",
  });
  const text = "여전히 고마워. ".repeat(30) + "내일 만나요.";
  await r("POST", "/letters", a, {
    body: text,
    photo: id,
    title: "내일",
    opensOn: "2026-11-27",
    request: "l",
  });
  const l = (await r("GET", "/state", b)).letters[0];
  assert.notEqual(l.opensOn, today);
  assert.equal(l.body, null);
  await assert.rejects(r("GET", "/photos/" + id, b), { status: 404 });
  await assert.rejects(r("GET", "/photos/" + id + "/thumbnail", b), {
    status: 404,
  });
  await assert.rejects(
    r("PUT", "/letters/" + l.id + "/bookmark", b, { quote: "내일 만나요." }),
    { status: 404 },
  );
  const thumb = await r("GET", "/photos/" + id + "/thumbnail", a);
  assert.equal((await sharp(Buffer.from(thumb.bytes)).metadata()).width, 320);
  advance(86400000);
  assert.ok((await r("GET", "/photos/" + id + "/thumbnail", b)).bytes.length);
  assert.equal(
    (await r("GET", "/state/summary", b)).letters[0].body.length,
    65,
  );
  assert.equal((await r("GET", "/letters/" + l.id + "/content", b)).body, text);
  assert.deepEqual(
    (await r("GET", "/letters/search", b, { query: "내일 만나요" })).ids,
    [l.id],
  );
  for (let i = 0; i < 2; i++)
    await r("PUT", "/letters/" + l.id + "/bookmark", b, {
      quote: "내일 만나요.",
    });
  assert.equal((await r("GET", "/state", b)).bookmarks.length, 1);
  assert.equal((await r("GET", "/state", a)).bookmarks.length, 0);
  await r("DELETE", "/letters/" + l.id + "/bookmark", b, {
    quote: "내일 만나요.",
  });
  assert.equal((await r("GET", "/state", b)).bookmarks.length, 0);
});
test("comfort expires on the room day, blind places become one course, and recovery replaces a single member", async (t) => {
  const { r, a, b, today, s, advance, store } = await pair(t);
  await r("PUT", "/comfort", a, { choice: "그냥 들어줘", day: today });
  assert.equal((await r("GET", "/state", b)).comforts[0].choice, "그냥 들어줘");
  await r("PUT", "/place-picks", a, { place: "서점" });
  assert.equal((await r("GET", "/state", b)).picks[0].place, null);
  await r("PUT", "/place-picks", b, { place: "공원" });
  const courses = await Promise.allSettled(
    [a, b].map((t) => r("POST", "/place-picks/course", t)),
  );
  assert.equal(courses.filter((c) => c.status === "fulfilled").length, 1);
  assert.equal((await r("GET", "/state", b)).itineraries[0].stops.length, 2);
  await r("PUT", "/meet", a, { lat: 37.5, lng: 127 });
  advance(86400000);
  await s.tick();
  assert.equal((await r("GET", "/state", b)).comforts.length, 0);
  assert.equal(
    (await store.transaction((q) => q.all("SELECT member FROM meets"))).length,
    0,
  );
  const me = (await r("GET", "/state", a)).me;
  const { code } = await r("POST", "/me/recovery", a);
  const { token } = await r("POST", "/recover", null, { code });
  assert.equal((await r("GET", "/state", token)).me, me);
  await assert.rejects(r("GET", "/state", a), { status: 401 });
  await assert.rejects(r("POST", "/recover", null, { code }), { status: 400 });
});
test("two new editors share a draft id and concurrent first saves retain one course", async (t) => {
  const { r, a, b, today } = await pair(t);
  const { id } = await r("GET", "/itineraries/draft", a);
  assert.equal((await r("GET", "/itineraries/draft", b)).id, id);
  const body = {
    draft: id,
    title: "첫 코스",
    area: "",
    day: today,
    stops: [{ time: "", place: "서점", note: "" }],
    request: "new",
  };
  const saved = await Promise.allSettled(
    [a, b].map((t) => r("POST", "/itineraries", t, body)),
  );
  assert.equal(saved.filter((v) => v.status === "fulfilled").length, 1);
  assert.equal(saved.find((v) => v.status === "rejected").reason.status, 409);
  assert.equal(
    (await r("GET", "/itineraries/" + id, b)).course.title,
    "첫 코스",
  );
  assert.notEqual((await r("GET", "/itineraries/draft", b)).id, id);
});

test("queued alerts survive a failed delivery and stop when their recipient recovers", async (t) => {
  const { r, a, b, store } = await pair(t);
  const member = (await r("GET", "/me", b)).id;
  const push = "ExponentPushToken[recipient]";
  await r("PUT", "/push-token", b, { token: push });
  const { pushQueue } = await import("./push-queue.mjs");
  let deliveries = [];
  const enqueue = (id) =>
    store.transaction((q) =>
      q.run(
        "INSERT INTO push_outbox(id,payload) VALUES(?,?)",
        id,
        JSON.stringify({
          recipient: member,
          message: { to: push, title: "밤편지", data: { path: "/letters" } },
        }),
      ),
    );
  await enqueue("one");
  const failed = pushQueue(store, async () => {
    throw Error("offline");
  });
  await assert.rejects(failed.flush());
  await store.transaction((q) =>
    q.run("UPDATE push_outbox SET retry_at=0 WHERE id=?", "one"),
  );
  const worker = pushQueue(store, async (batch) => {
    deliveries.push(...batch);
    return batch.map(() => ({ status: "ok" }));
  });
  await worker.flush();
  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].to, push);
  await enqueue("two");
  const { code } = await r("POST", "/me/recovery", b);
  await r("POST", "/recover", null, { code });
  await r("PUT", "/push-token", a, { token: push });
  await worker.flush();
  assert.equal(deliveries.length, 1);
  assert.equal(
    (await store.transaction((q) => q.all("SELECT id FROM push_outbox")))
      .length,
    0,
  );
});

test("two partners can append places concurrently and keep the contributor when editing the route", async (t) => {
  const { shareStop } = await import("../src/share-stop.ts");
  const { r, a, b, today } = await pair(t);
  const { id } = await r("GET", "/itineraries/draft", a),
    path = "/itineraries/" + id;
  const append = (token, place, key) =>
    shareStop(
      id,
      today,
      { place, time: "", note: "", suggestionId: key },
      () => r("GET", path, token),
      (route, body, method = "POST") => r(method, route, token, body),
    );
  await Promise.all([
    append(a, "동네 책방", "a-book"),
    append(b, "강변 산책", "b-walk"),
  ]);
  const { course } = await r("GET", path, b);
  assert.equal(course.stops.length, 2);
  const me = (await r("GET", "/me", a)).id;
  const partner = (await r("GET", "/me", b)).id;
  assert.deepEqual(
    Object.fromEntries(course.stops.map((s) => [s.place, s.suggestedBy])),
    { "동네 책방": me, "강변 산책": partner },
  );
  assert.equal(await append(a, "동네 책방", "a-book"), "added");
  assert.equal(await append(b, "동네 책방", "another"), "already");
  const changed = course.stops
    .toReversed()
    .map((s) => ({ ...s, note: "오후", suggestedBy: "untrusted" }));
  await r("PUT", path, b, { ...course, stops: changed });
  assert.deepEqual(
    (await r("GET", path, a)).course.stops,
    course.stops.toReversed().map((s) => ({ ...s, note: "오후" })),
  );
});

test("a received handwritten letter can be bookmarked whole and reopened on the original paper", async (t) => {
  const { r, a, b, today, advance } = await pair(t);
  const strokes = [
    {
      c: "heart",
      w: 2,
      p: [
        [0.2, 0.3, 0],
        [0.4, 0.5, 100],
      ],
    },
  ];
  await r("POST", "/letters", a, {
    request: "hand",
    opensOn: "2026-11-27",
    title: "고마워요",
    body: "",
    strokes,
    paper: "grid",
  });
  const { id } = (await r("GET", "/state", b)).letters[0];
  const path = "/letters/" + id + "/bookmark";
  await assert.rejects(r("PUT", path, b, { kind: "hand" }), { status: 404 });
  advance(86400000);
  await assert.rejects(r("PUT", path, a, { kind: "hand" }), { status: 400 });
  for (let i = 0; i < 2; i++) await r("PUT", path, b, { kind: "hand" });
  const state = await r("GET", "/state/summary", b);
  assert.deepEqual(
    state.bookmarks.map((x) => ({ ...x })),
    [{ letter: id, quote: "", kind: "hand" }],
  );
  assert.equal(state.letters[0].paper, "grid");
  assert.deepEqual(
    (await r("GET", "/letters/" + id + "/strokes", b)).strokes,
    strokes,
  );
  assert.deepEqual((await r("GET", "/state", a)).bookmarks, []);
  await r("DELETE", path, b, { kind: "hand" });
  assert.deepEqual((await r("GET", "/state", b)).bookmarks, []);
  await r("POST", "/letters", a, {
    request: "typed",
    title: "안녕",
    body: "글로 쓴 편지예요.",
  });
  const typed = (await r("GET", "/state", b)).letters.find(
    (l) => l.title === "안녕",
  );
  await assert.rejects(
    r("PUT", "/letters/" + typed.id + "/bookmark", b, { kind: "hand" }),
    { status: 400 },
  );
});

test("an unchanged home poll skips the history tables before constructing a response", async (t) => {
  const sqlite = sqliteStore(":memory:");
  let reads = [];
  const store = {
    transaction: (fn) =>
      sqlite.transaction((q) =>
        fn({
          ...q,
          get(sql, ...params) {
            reads.push(sql);
            return q.get(sql, ...params);
          },
          all(sql, ...params) {
            reads.push(sql);
            return q.all(sql, ...params);
          },
        }),
      ),
    close: () => sqlite.close(),
  };
  const { r, a } = await pair(t, store);
  reads = [];
  const view = { build: "sample", legacyNotes: false };
  const first = await r("GET", "/state/summary", a, {}, view);
  const full = reads.length;
  assert.ok(reads.some((sql) => sql.includes("FROM letters")));
  reads = [];
  const cached = await r(
    "GET",
    "/state/summary",
    a,
    {},
    { ...view, ifNoneMatch: first.tag },
  );
  assert.equal(cached.state, null);
  assert.ok(
    reads.every(
      (sql) => !/FROM (letters|photos|answers|likes|itineraries)/.test(sql),
    ),
  );
  assert.ok(reads.length < full);
  t.diagnostic(
    `SQLite read statements per home poll, full ${full}, unchanged ${reads.length}`,
  );
});
