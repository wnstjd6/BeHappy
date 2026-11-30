import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import {
  randomBytes,
  randomUUID,
  createHash,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { createService } from "./service.mjs";
import {
  databaseTLS,
  runtimeDatabaseUrl,
  runtimePhotos,
} from "./store-postgres.mjs";
import { X509Certificate } from "node:crypto";

test("Supabase DB connections verify the peer with the project's production CA", () => {
  const options = databaseTLS(
    "postgres://fixture@aws-1-ap-northeast-2.pooler.supabase.com/postgres",
  );
  assert.equal(options.rejectUnauthorized, true);
  assert.equal(
    new X509Certificate(options.ca.at(-1)).fingerprint256,
    "80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA",
  );
  assert.equal(
    databaseTLS("postgres://fixture@db.example.test/postgres"),
    "verify-full",
  );
});

test("cloud storage uses the scoped login and shares one session across simultaneous uploads", async (t) => {
  const scoped =
    "postgresql://behappy_runtime.project:fixture@pool.example.test:5432/postgres";
  assert.equal(runtimeDatabaseUrl(scoped), scoped);
  assert.equal(
    runtimeDatabaseUrl(scoped + "?connect_timeout=10"),
    scoped + "?connect_timeout=10",
  );
  assert.throws(() =>
    runtimeDatabaseUrl(scoped.replace("behappy_runtime", "postgres")),
  );
  assert.throws(() => runtimeDatabaseUrl(scoped + "?user=postgres"));
  assert.throws(() => runtimeDatabaseUrl(scoped + "?sslmode=disable"));
  assert.equal(
    runtimeDatabaseUrl(scoped + "?sslmode=verify-full"),
    scoped + "?sslmode=verify-full",
  );
  const url = "https://example.test",
    pub = "sb_publishable_test",
    email = "storage-bot@behappy.invalid";
  assert.throws(() => runtimePhotos(url, "sb_secret_test", email, "fixture"));
  assert.throws(() => runtimePhotos(url, pub, "owner@example.test", "fixture"));
  const requests = [];
  t.mock.method(globalThis, "fetch", async (path, options) => {
    requests.push({ path: path.pathname, ...options });
    return path.pathname.startsWith("/auth/")
      ? Response.json({ access_token: "fixture-session", expires_in: 3600 })
      : new Response(null, { status: 200 });
  });
  const photos = runtimePhotos(url, pub, email, "fixture");
  await photos.checkAccess();
  await Promise.all(
    ["one", "two"].map((id) =>
      photos.upload(
        "room",
        "author",
        id,
        Buffer.from(id),
        "application/octet-stream",
      ),
    ),
  );
  assert.equal(requests.length, 4);
  assert.ok(requests.every((request) => request.redirect === "error"));
  assert.deepEqual(JSON.parse(requests[0].body), {
    email,
    password: "fixture",
  });
  assert.equal(requests[1].path, "/storage/v1/object/list/behappy-photos");
  assert.equal(requests[1].headers.Authorization, "Bearer fixture-session");
  for (const request of requests.slice(2)) {
    assert.ok(
      request.path.startsWith("/storage/v1/object/behappy-photos/room/"),
    );
    assert.equal(request.headers.Authorization, "Bearer fixture-session");
    assert.equal(request.headers.apikey, pub);
  }
});

// Exercise the same mobile transport against the service. Node's AES-GCM uses
// the native modules' nonce || ciphertext || tag wire format.
const memory = new Map();
const native = {
  newId: randomUUID,
  newKey: () => randomBytes(32).toString("base64"),
  fingerprint: (k) =>
    createHash("sha256").update(Buffer.from(k, "base64")).digest("hex"),
  async seal(k, input, aad, binary) {
    const nonce = randomBytes(12),
      c = createCipheriv("aes-256-gcm", Buffer.from(k, "base64"), nonce);
    c.setAAD(Buffer.from(aad));
    return Buffer.concat([
      nonce,
      c.update(Buffer.from(input, binary ? "base64" : "utf8")),
      c.final(),
      c.getAuthTag(),
    ]).toString("base64");
  },
  async open(k, input, aad, binary) {
    const box = Buffer.from(input, "base64"),
      d = createDecipheriv(
        "aes-256-gcm",
        Buffer.from(k, "base64"),
        box.subarray(0, 12),
      );
    d.setAAD(Buffer.from(aad));
    d.setAuthTag(box.subarray(-16));
    return Buffer.concat([d.update(box.subarray(12, -16)), d.final()]).toString(
      binary ? "base64" : "utf8",
    );
  },
};
globalThis.mobileTestCrypto = native;
globalThis.mobileTestKeys = memory;
const modules = {
  expo: "export function requireOptionalNativeModule(){return globalThis.mobileTestCrypto}",
  "expo-secure-store":
    "export const WHEN_UNLOCKED_THIS_DEVICE_ONLY=1; export const getItem=k=>globalThis.mobileTestKeys.get(k); export const setItem=(k,v)=>globalThis.mobileTestKeys.set(k,v); export const getItemAsync=async k=>globalThis.mobileTestKeys.get(k); export const setItemAsync=async(k,v)=>globalThis.mobileTestKeys.set(k,v);",
};
const hooks = registerHooks({
  resolve(name, ctx, next) {
    if (Object.hasOwn(modules, name))
      return {
        url: "data:text/javascript," + encodeURIComponent(modules[name]),
        shortCircuit: true,
      };
    return next(name, ctx);
  },
});
const { openState, protectWrite, keepKey, unseal, newPrivateKey } =
  await import("../src/private-content.ts");
hooks.deregister();

test("device drafts migrate to authenticated ciphertext and survive queued saves", async () => {
  const files = new Map();
  class File {
    constructor(dir, name) {
      this.name = name;
    }
    get exists() {
      return files.has(this.name);
    }
    textSync() {
      return files.get(this.name);
    }
    write(value) {
      files.set(this.name, value);
    }
    moveSync(target) {
      files.set(target.name, this.textSync());
      this.delete();
    }
    delete() {
      files.delete(this.name);
    }
  }
  globalThis.mobileDraftFS = {
    File,
    Paths: {
      document: { list: () => [...files.keys()].map((name) => ({ name })) },
    },
  };
  const mocks = {
    ...modules,
    "react-native": "export const Platform={OS:'ios'};",
    "expo-file-system": "export const {File,Paths}=globalThis.mobileDraftFS;",
  };
  const hooks = registerHooks({
    resolve(name, ctx, next) {
      if (Object.hasOwn(mocks, name))
        return {
          url: "data:text/javascript," + encodeURIComponent(mocks[name]),
          shortCircuit: true,
        };
      if (
        ["./draft-cipher", "./draft-files", "./private-content"].includes(name)
      )
        return next(name + ".ts", ctx);
      return next(name, ctx);
    },
  });
  let store;
  try {
    store = await import("../src/draft-storage.ts");
  } finally {
    hooks.deregister();
  }
  const id = "behappy-letter-qa-night";
  const draft = { request: "preserved", body: "private fixture", strokes: [] };
  files.set(id + ".json", JSON.stringify(draft));
  await store.migrateLocalDrafts();
  assert.ok(!files.get(id + ".json").includes(draft.body));
  assert.deepEqual(await store.readDraft(id), draft);
  await Promise.all([
    store.saveDraft(id, { ...draft, body: "revised" }),
    store.saveDraft(id, null),
  ]);
  assert.equal(store.hasDraft(id), false);
  await store.saveDraft(id, draft);
  const other = "behappy-letter-other-night";
  files.set(other + ".json", files.get(id + ".json"));
  await assert.rejects(store.readDraft(other));
  assert.equal(
    store.hasDraft(other),
    true,
    "a read failure preserves the file",
  );
});

test("two devices open encrypted letters and photos while storage, previews and pushes contain no plaintext", async (t) => {
  const pushes = [];
  let now = new Date("2026-11-25T10:00:00Z");
  const s = createService(
    ":memory:",
    () => now,
    async (m) => {
      pushes.push(...m);
      return [];
    },
  );
  t.after(() => s.close());
  const r = (method, path, token, body) => s.handle(method, path, token, body);
  const { token: a } = await r("POST", "/rooms", null, {
    name: "A",
    since: "2025-01-01",
  });
  const first = await r("GET", "/state", a);
  const { token: b } = await r("POST", "/join", null, {
    name: "B",
    invite: first.invite,
  });
  await r("PUT", "/push-token", b, { token: "ExpoPushToken[privateTest]" });
  await openState(a, first, false);
  const key = newPrivateKey(),
    fingerprint = await keepKey(a, key);
  await r("PUT", "/room/privacy", a, { fingerprint });
  const bound = await openState(a, await r("GET", "/state", a), false);
  await openState(b, await r("GET", "/state", b), false);
  await assert.rejects(() => keepKey(b, newPrivateKey()));
  await assert.rejects(() =>
    r("PUT", "/room/privacy", b, { fingerprint: "a".repeat(64) }),
  );
  await assert.rejects(() =>
    protectWrite(b, "/letters", "POST", { body: "NO" }, true),
  );
  await keepKey(b, key);
  await assert.rejects(() =>
    r("POST", "/photos", a, { request: "plain", image: "raw" }),
  );
  const history = JSON.stringify({
    starts: ["2026-01-10", "2026-11-25"],
    ends: [],
  });
  const forecast = JSON.stringify({ next: "2026-12-23" });
  const cycle = await protectWrite(
    a,
    "/cycle",
    "PUT",
    { data: history, summary: forecast, share: true },
    true,
  );
  for (const field of ["data", "summary"])
    await assert.rejects(
      r("PUT", "/cycle", a, { ...cycle, [field]: "invalid format" }),
      { status: 400 },
    );
  await r("PUT", "/cycle", a, cycle);
  const partner = await r("GET", "/state/summary", b);
  assert.equal(partner.cycles[0].data, "");
  assert.notEqual(partner.cycles[0].summary, forecast);
  assert.equal((await openState(b, partner, true)).cycles[0].summary, forecast);
  assert.equal(
    (await openState(a, await r("GET", "/state", a), false)).cycles[0].data,
    history,
  );
  await r("DELETE", "/cycle/summary", a, {});
  assert.deepEqual((await r("GET", "/state", b)).cycles, []);
  assert.equal(
    (await openState(a, await r("GET", "/state", a), false)).cycles[0].data,
    history,
  );
  const privateText = "정말 소중한 비밀",
    privateTitle = "너에게만",
    caption = "우리 추억",
    pixels = Buffer.from("private image bytes").toString("base64");
  const upload = await protectWrite(
    a,
    "/photos",
    "POST",
    { request: "photo1", kind: "letter", image: pixels },
    true,
  );
  const photo = await r("POST", "/photos", a, upload);
  const strokes = [
    {
      c: "ink",
      w: 1,
      p: [
        [0, 0, 0],
        [1, 1, 30],
      ],
    },
  ];
  const write = await protectWrite(
    a,
    "/letters",
    "POST",
    {
      request: "letter",
      body: privateText,
      title: privateTitle,
      opensOn: "2026-11-26",
      photo: photo.id,
      strokes,
    },
    true,
  );
  await r("POST", "/letters", a, write);
  assert.deepEqual(await r("POST", "/letters", a, write), { ok: true });
  let wire = await r("GET", "/state/summary", b);
  for (const plain of [privateText, privateTitle, key])
    assert.ok(!JSON.stringify(wire).includes(plain));
  let locked = await openState(b, wire, true);
  assert.equal(locked.letters[0].title, privateTitle);
  assert.equal(locked.letters[0].body, null);
  await assert.rejects(() => r("GET", "/photos/" + photo.id + "/thumbnail", b));
  await assert.rejects(() => r("GET", "/letters/" + write.id + "/content", b));
  now = new Date("2026-11-26T10:00:00Z");
  wire = await r("GET", "/state/summary", b);
  assert.equal((await openState(b, wire, true)).letters[0].body, privateText);
  const detail = await r("GET", "/letters/" + write.id + "/content", b);
  assert.equal(await unseal(b, write.id + "/body", detail.body), privateText);
  await assert.rejects(() => unseal(b, write.id + "/title", detail.body));
  const ink = await r("GET", "/letters/" + write.id + "/strokes", b);
  assert.deepEqual(
    JSON.parse(await unseal(b, write.id + "/strokes", ink.sealedStrokes)),
    strokes,
  );
  const file = await r("GET", "/photos/" + photo.id + "/thumbnail", b);
  assert.notEqual(file.bytes.toString("base64"), pixels);
  assert.equal(
    await unseal(
      b,
      photo.id + "/photo",
      "bh1." + file.bytes.toString("base64"),
      true,
    ),
    pixels,
  );
  const bad = Buffer.from(file.bytes);
  bad[15] ^= 1;
  await assert.rejects(() =>
    unseal(b, photo.id + "/photo", "bh1." + bad.toString("base64"), true),
  );
  const daily = await protectWrite(
    a,
    "/photos",
    "POST",
    { request: "daily", caption, image: pixels },
    true,
  );
  await r("POST", "/photos", a, daily);
  const state = await r("GET", "/state", b);
  assert.ok(!JSON.stringify(state).includes(caption));
  assert.equal((await openState(b, state, false)).photos[0].caption, caption);
  const path = "/letters/" + write.id + "/bookmark";
  await r(
    "PUT",
    path,
    b,
    await protectWrite(b, path, "PUT", { quote: privateText }, true),
  );
  assert.equal(
    (await openState(b, await r("GET", "/state", b), false)).bookmarks[0].quote,
    privateText,
  );
  await r(
    "DELETE",
    path,
    b,
    await protectWrite(b, path, "DELETE", { quote: privateText }, true),
  );
  assert.equal((await r("GET", "/state", b)).bookmarks.length, 0);
  assert.ok(pushes.some((message) => message.data.path === "/"));
  for (const plain of [caption, privateText, privateTitle, key])
    assert.ok(!JSON.stringify(pushes).includes(plain));
  assert.ok(bound.privacy.required);
});

test("personal notes migrate without losing edits, stay private, and recover with the owner's separate key", async (t) => {
  const service = createService(":memory:");
  t.after(() => service.close());
  const r = service.handle;
  const { token: a } = await r("POST", "/rooms", null, {
    name: "A",
    since: "2025-01-01",
  });
  const state = (token) => r("GET", "/state", token);
  const { token: b } = await r("POST", "/join", null, {
    name: "B",
    invite: (await state(a)).invite,
  });
  const text = "딸기 케이크";
  await r("POST", "/likes", a, { text, request: "legacy", kind: "gift" });
  const [original] = (await state(a)).likes;
  await r("PUT", "/likes/" + original.id, a, {
    text: "치즈 케이크",
    kind: "food",
    done: true,
  });
  await openState(a, await state(a), false);
  const ownKey = newPrivateKey();
  const fingerprint = await keepKey(a, ownKey, true);
  await r("PUT", "/me/note-key", a, { fingerprint });
  await openState(a, await state(a), false);
  const sealPath = "/likes/" + original.id + "/seal";
  const encrypt = (path, body, method = "PUT") =>
    protectWrite(a, path, method, body, true);
  const migrate = (note) =>
    encrypt(sealPath, { text: note.text, revision: note.revision });
  assert.deepEqual(await r("PUT", sealPath, a, await migrate(original)), {
    migrated: false,
  });
  const [updated] = (await state(a)).likes;
  const sealed = await migrate(updated);
  assert.ok(!JSON.stringify(sealed).includes(updated.text));
  assert.deepEqual(await r("PUT", sealPath, a, sealed), { migrated: true });
  assert.deepEqual(await r("PUT", sealPath, a, sealed), { migrated: false });
  const fresh = await encrypt(
    "/likes",
    { text, request: "new", kind: "food" },
    "POST",
  );
  await r("POST", "/likes", a, fresh);
  await r("POST", "/likes", a, fresh);
  const wire = await state(a);
  assert.equal(wire.likes.length, 2);
  assert.ok(
    wire.likes.every((note) => note.sealed && note.text.startsWith("bh1.")),
  );
  const migrated = (await openState(a, wire, false)).likes.find(
    (n) => n.id === original.id,
  );
  assert.deepEqual(
    [migrated.text, migrated.kind, migrated.done],
    [updated.text, "food", 1],
  );
  assert.equal(
    (await r("GET", "/state", a, {}, { legacyNotes: true })).likes.length,
    0,
  );
  assert.deepEqual((await state(b)).likes, []);
  assert.equal((await state(b)).privacy.noteFingerprint, null);
  await assert.rejects(
    r("PUT", "/likes/" + original.id, a, { text, kind: "food" }),
    { status: 409 },
  );
  await assert.rejects(
    r("PUT", "/likes/" + original.id, a, { ...sealed, text }),
    { status: 400 },
  );
  await assert.rejects(
    r("PUT", "/me/note-key", a, { fingerprint: "f".repeat(64) }),
    { status: 409 },
  );
  const { code } = await r("POST", "/me/recovery", a);
  const { token: replacement } = await r("POST", "/recover", null, { code });
  memory.clear();
  assert.ok(
    (await openState(replacement, await state(replacement), false)).likes.every(
      (n) => n.text === "",
    ),
  );
  await assert.rejects(keepKey(replacement, newPrivateKey(), true));
  await keepKey(replacement, ownKey, true);
  const damaged = await state(replacement);
  damaged.likes.find((n) => n.id === original.id).text = fresh.text;
  const partial = await openState(replacement, damaged, false);
  assert.equal(
    partial.likes.find((n) => n.id === original.id).unreadable,
    true,
  );
  assert.equal(partial.likes.find((n) => n.id === fresh.id).text, text);
  const restored = await openState(
    replacement,
    await state(replacement),
    false,
  );
  assert.equal(restored.likes.find((n) => n.id === fresh.id).text, text);
});
