// Run requests through the actual Node HTTP parser and Nest routes without opening a TCP port.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Duplex } from "node:stream";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApi } from "./dist/bootstrap.js";

function request(server, method, path, token, body) {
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
      const meal = await send("PUT", "/meal-preference", token, { day: state.today, avoid: "면" });
      assert.equal(meal.status, 200);
      assert.deepEqual(JSON.parse((await send("GET", "/state", token)).body).mealPreferences, [
        { author: state.me, avoid: "면" },
      ]);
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
