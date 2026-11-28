// Run requests through the actual Node HTTP parser and Nest routes without opening a TCP port.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Duplex } from "node:stream";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { publicAccessBudget } from "./dist/public-access.js";
import { createApi } from "./dist/bootstrap.js";
import { createService } from "./service.mjs";

test("a protected request without a token needs no database connection", async () => {
  const service = createService({
    transaction() { assert.fail("unexpected database transaction"); },
  });
  await assert.rejects(service.handle("GET", "/state/summary"), { status: 401 });
});

test("public admission budgets expire and independent routes retain their allowance", () => {
  let now = 1000;
  const admit = publicAccessBudget(() => now, 1, 2);
  assert.equal(admit("/join", "A"), 0);
  assert.equal(admit("/join", "A"), 60);
  assert.equal(admit("/join", "B"), 0);
  assert.equal(admit("/join", "C"), 60);
  assert.equal(admit("/recover", "A"), 0);
  now += 60000;
  assert.equal(admit("/join", "A"), 0);
});

function request(server, method, path, token, body, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const connection = new Duplex({
      read() {},
      write(chunk, encoding, done) {
        chunks.push(Buffer.from(chunk));
        done();
      },
    });
    connection.on("error", reject);
    connection.on("finish", () => {
      const raw = Buffer.concat(chunks);
      const boundary = raw.indexOf("\r\n\r\n");
      const headers = raw.subarray(0, boundary).toString();
      resolve({
        status: Number(headers.split(" ")[1]),
        headers,
        body: raw.subarray(boundary + 4),
      });
    });
    const contents = body ? JSON.stringify(body) : "";
    server.emit("connection", connection);
    connection.push(
      [
        method + " " + path + " HTTP/1.1",
        "Host: localhost",
        "Connection: close",
        "Content-Type: application/json",
        "Content-Length: " + Buffer.byteLength(contents),
        ...(token ? ["Authorization: Bearer " + token] : []),
        ...Object.entries(extraHeaders).map(
          ([name, value]) => name + ": " + value,
        ),
        "",
        contents,
      ].join("\r\n"),
    );
  });
}

test(
  "Nest routes preserve authentication, JSON contracts, and private photo bytes",
  { timeout: 10000 },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "behappy-nest-"));
    process.env.TWOCUT_DATA_DIR = dir;
    const app = await createApi();
    try {
      await app.init();
      const send = (...args) => request(app.getHttpServer(), ...args);
      const health = await send("GET", "/health");
      assert.equal(health.status, 200);
      const { buildId } = await import("./dist/build-id.mjs");
      assert.match(
        health.headers,
        new RegExp("x-behappy-build: " + buildId, "i"),
      );
      assert.equal(health.body.toString(), "behappy-api");
      const bad = await send("GET", "/state");
      assert.equal(bad.status, 401);
      assert.equal(typeof JSON.parse(bad.body).error, "string");
      const created = await send("POST", "/rooms", null, {
        name: "하나",
        title: "우리",
        zone: "Asia/Seoul",
        since: "2025-01-01",
      });
      assert.equal(created.status, 200);
      const { token } = JSON.parse(created.body);
      const state = JSON.parse((await send("GET", "/state", token)).body);
      assert.equal(state.title, "우리");
      assert.equal(state.questions.length, 1);
      assert.equal((await send("PUT", "/comfort")).status, 401);
      const partner = await send("POST", "/join", null, {
        invite: state.invite,
        name: "둘",
      });
      const partnerToken = JSON.parse(partner.body).token;
      const choose = (choice) =>
        send("PUT", "/comfort", token, { day: state.today, choice });
      for (const choice of [
        "그냥 들어줘",
        "같이 웃고 싶어",
        "힘나는 말 한마디",
        "",
      ]) {
        assert.equal((await choose(choice)).status, 200);
        for (const viewer of [token, partnerToken]) {
          const snapshot = await send("GET", "/state/summary", viewer);
          assert.deepEqual(
            JSON.parse(snapshot.body).comforts,
            choice ? [{ member: state.me, choice }] : [],
          );
        }
      }
      const meal = await send("PUT", "/meal-preference", token, {
        day: state.today,
        avoid: "면",
      });
      assert.equal(meal.status, 200);
      assert.deepEqual(
        JSON.parse((await send("GET", "/state", token)).body).mealPreferences,
        [{ author: state.me, avoid: "면" }],
      );
      const add = await send("POST", "/expressions", token, {
        term: "충전콩",
        meaning: "안아 달라는 신호",
        request: "word-1",
      });
      assert.equal(add.status, 200);
      const [word] = JSON.parse(
        (await send("GET", "/state", token)).body,
      ).expressions;
      assert.equal(
        (
          await send("PUT", "/expressions/" + word.id, token, {
            ...word,
            example: "충전콩 할까요?",
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await send("DELETE", "/expressions/" + word.id, token, {
            revision: 1,
          })
        ).status,
        200,
      );
      assert.deepEqual(
        JSON.parse((await send("GET", "/state", token)).body).expressions,
        [],
      );
      const bytes = Buffer.from([255, 216, 255, 224, 0, 1, 255, 217]);
      const uploaded = await send("POST", "/photos", token, {
        image: bytes.toString("base64"),
        request: "photo-1",
      });
      assert.equal(uploaded.status, 200);
      const picture = await send(
        "GET",
        "/photos/" + JSON.parse(uploaded.body).id,
        token,
      );
      assert.match(picture.headers, /content-type: image\/jpeg/i);
      assert.match(picture.headers, /cache-control: private, no-store/i);
      assert.deepEqual(picture.body, bytes);
    } finally {
      await app.close();
      rmSync(dir, { recursive: true, force: true });
      delete process.env.TWOCUT_DATA_DIR;
    }
  },
);

for (const [environment, expectedMode] of [
  ["production", "public"],
  ["development", "development"],
]) {
  test("tunnel access in " + environment, async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "behappy-tunnel-"));
    const settings = {
      TWOCUT_DATA_DIR: dir,
      NODE_ENV: environment,
      BEHAPPY_DEV: "1",
    };
    for (const [key, value] of Object.entries(settings)) {
      const original = process.env[key];
      process.env[key] = value;
      t.after(() => {
        if (original === undefined) delete process.env[key];
        else process.env[key] = original;
      });
    }
    const app = await createApi();
    t.after(async () => {
      await app.close();
      rmSync(dir, { recursive: true, force: true });
    });
    await app.init();
    const send = (...args) => request(app.getHttpServer(), ...args);
    const tunnel = { "CF-Ray": "test" };
    assert.match(
      (await send("GET", "/health")).headers,
      new RegExp("x-behappy-mode: " + expectedMode, "i"),
    );
    const room = { name: "하나", since: "2025-01-01" };
    assert.equal(
      (await send("POST", "/rooms", null, room, tunnel)).status,
      403,
    );
    const { token } = JSON.parse(
      (await send("POST", "/rooms", null, room)).body,
    );
    const { invite } = JSON.parse(
      (await send("GET", "/state", token, null, tunnel)).body,
    );
    const joined = await send(
      "POST",
      "/join",
      null,
      { name: "둘", invite },
      tunnel,
    );
    assert.equal(joined.status, 200);
    assert.equal(
      (await send("POST", "/dev/partner-token", token, {}, tunnel)).status,
      404,
    );
    assert.equal(
      (await send("POST", "/dev/partner-token", token)).status,
      environment === "production" ? 404 : 200,
    );

    if (environment === "production") {
      assert.equal(
        (await send("GET", "/state", null, null, { Authorization: token }))
          .status,
        401,
      );
      for (const [method, path] of [
        ["GET", "/state"],
        ["GET", "/photos/example"],
        ["POST", "/letters"],
        ["GET", "/letters/example/strokes"],
        ["POST", "/itineraries"],
        ["PUT", "/itineraries/example"],
        ["GET", "/places"],
        ["GET", "/regions"],
        ["GET", "/nearby"],
      ]) {
        assert.equal(
          (await send(method, path, "invalid", null, tunnel)).status,
          401,
          method + " " + path,
        );
      }
      assert.equal(
        (await send("POST", "/join", null, { name: "A".repeat(25 * 1024) }))
          .status,
        413,
      );
      const limit = 12 * 1024 * 1024;
      const padding = "x".repeat(
        limit - Buffer.byteLength(JSON.stringify({ padding: "" })),
      );
      assert.equal(
        (await send("POST", "/photos", null, { padding })).status,
        401,
      );
      assert.equal(
        (await send("POST", "/photos", token, { padding: padding + "x" }))
          .status,
        413,
      );
    }
  });
}

test(
  "two clients receive course updates and presence only in their own room",
  { timeout: 10000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "behappy-live-"));
    const old = process.env.TWOCUT_DATA_DIR;
    process.env.TWOCUT_DATA_DIR = dir;
    const app = await createApi();
    const sockets = [];
    t.after(async () => {
      for (const socket of sockets) socket.destroy();
      await app.close();
      if (old === undefined) delete process.env.TWOCUT_DATA_DIR;
      else process.env.TWOCUT_DATA_DIR = old;
      rmSync(dir, { recursive: true, force: true });
    });
    await app.init();
    const http = app.getHttpServer();
    async function call(method, path, token, body) {
      const res = await request(http, method, path, token, body);
      assert.equal(res.status, 200, method + " " + path);
      return JSON.parse(res.body);
    }
    function connect(token, id) {
      let received = "";
      const socket = new Duplex({
        read() {},
        write(chunk, encoding, done) {
          received += chunk.toString();
          done();
        },
      });
      sockets.push(socket);
      http.emit("connection", socket);
      socket.push(
        "GET /itineraries/" +
          id +
          "/events HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer " +
          token +
          "\r\n\r\n",
      );
      return {
        text: () => received,
        clear() {
          received = "";
        },
      };
    }
    async function until(predicate, limit = 1000) {
      const start = performance.now();
      while (!predicate()) {
        if (performance.now() - start > limit) throw Error("실시간 응답 지연");
        await new Promise((r) => setTimeout(r, 5));
      }
    }
    const newRoom = () =>
      call("POST", "/rooms", undefined, { name: "A", since: "2025-01-01" });
    const { token: a } = await newRoom(),
      { token: other } = await newRoom();
    const state = await call("GET", "/state", a);
    const { token: b } = await call("POST", "/join", undefined, {
      name: "B",
      invite: state.invite,
    });
    const { id } = await call("GET", "/itineraries/draft", a);
    assert.equal(
      (await request(http, "GET", "/itineraries/" + id + "/events", other))
        .status,
      404,
    );
    const own = await call("GET", "/itineraries/draft", other);
    const left = connect(a, id),
      right = connect(b, id),
      separate = connect(other, own.id);
    await until(
      () =>
        left.text().includes("presence") &&
        right.text().includes(state.me) &&
        separate.text().includes("sync"),
    );
    left.clear();
    right.clear();
    separate.clear();
    const start = performance.now();
    await call("POST", "/itineraries", a, {
      draft: id,
      title: "저녁 산책",
      day: state.today,
      area: "",
      stops: [{ place: "공원", time: "", note: "" }],
      request: "shared",
    });
    await until(() => right.text().includes("event: sync"));
    assert.ok(performance.now() - start < 1000);
    assert.equal(separate.text().includes("event: sync"), false);
    assert.equal(
      (await call("GET", "/itineraries/" + id, b)).course.title,
      "저녁 산책",
    );
    const initial = await request(http, "GET", "/state/summary", b);
    const etag = /etag: ([^\r\n]+)/i.exec(initial.headers)[1];
    assert.equal(
      (
        await request(http, "GET", "/state/summary", b, null, {
          "If-None-Match": etag,
        })
      ).status,
      304,
    );
  },
);

test("presence expires after thirty seconds without a pulse", async (t) => {
  const { EventEmitter } = await import("node:events");
  const { ItineraryLive } = await import("./dist/itinerary-live.js");
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const response = new EventEmitter();
  let closed = false,
    frames = [];
  response.status = response.set = response.flushHeaders = () => response;
  response.write = (frame) => frames.push(frame);
  response.end = () => {
    closed = true;
    response.emit("close");
  };
  const live = new ItineraryLive();
  live.open({ id: "me", room: "room", session: "current" }, "course", response);
  t.mock.timers.tick(29999);
  assert.equal(closed, false);
  t.mock.timers.tick(1);
  assert.equal(closed, true);
  const count = frames.length;
  live.changed("room", "course");
  assert.equal(frames.length, count);
});
