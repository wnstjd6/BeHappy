import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { postgresStore } from "./store-postgres.mjs";
import { createService } from "./service.mjs";

test(
  "PostgreSQL persists shared courses and private photo metadata across clients",
  { skip: !process.env.BEHAPPY_TEST_DATABASE_URL },
  async (t) => {
    const url = process.env.BEHAPPY_TEST_DATABASE_URL;
    // CI provides a disposable PostgreSQL database exclusively for this suite.
    const admin = postgres(url, { max: 1 });
    t.after(() => admin.end());
    await admin.begin((tx) => tx.unsafe(readSchema).simple());
    const objects = new Map();
    const files = {
      upload: async (room, member, key, bytes) => {
        const object = room + "/" + key;
        objects.set(object, bytes);
        return object;
      },
      read: async (key) => objects.get(key),
      remove: async (key) => objects.delete(key),
    };
    const service = () =>
      createService(
        postgresStore(url, files, postgres(url, { max: 2, prepare: false })),
      );
    const first = service();
    const { token: a } = await first.handle("POST", "/rooms", null, {
      name: "테스트",
      since: "2025-01-01",
    });
    const { invite, today } = await first.handle("GET", "/state", a);
    const { token: b } = await first.handle("POST", "/join", null, {
      name: "둘",
      invite,
    });
    const image = Buffer.from([255, 216, 255, 224, 0, 1, 255, 217]).toString(
      "base64",
    );
    const { id: photo } = await first.handle("POST", "/photos", a, {
      image,
      request: "photo",
    });
    const { id } = await first.handle("GET", "/itineraries/draft", b);
    const body = {
      title: "책방",
      day: today,
      area: "",
      stops: [{ place: "서점", time: "", note: "" }],
      draft: id,
      request: "course",
    };
    await first.handle("POST", "/itineraries", b, body);
    await first.close();
    const next = service();
    t.after(() => next.close());
    assert.equal(
      Buffer.from(
        (await next.handle("GET", "/photos/" + photo, b)).bytes,
      ).toString("base64"),
      image,
    );
    const results = await Promise.allSettled(
      [a, b].map((token) =>
        next.handle("PUT", "/itineraries/" + id, token, {
          ...body,
          revision: 0,
        }),
      ),
    );
    assert.equal(results.filter((v) => v.status === "fulfilled").length, 1);
    assert.equal(
      results.find((v) => v.status === "rejected").reason.status,
      409,
    );
    assert.equal(
      (await next.handle("GET", "/itineraries/" + id, a)).course.revision,
      1,
    );
  },
);
const readSchema = await readFile(
  new URL("./postgres-schema.sql", import.meta.url),
  "utf8",
);
