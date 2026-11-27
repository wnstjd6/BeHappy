import test from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { draftFiles, draftKey } from "../src/draft-files.ts";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "behappy-drafts-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function open() {
    return draftFiles((name) => {
      const path = join(root, name);
      return {
        path,
        get exists() {
          return existsSync(path);
        },
        textSync: () => readFileSync(path, "utf8"),
        write: (value) => writeFileSync(path, value),
        moveSync: (target) => renameSync(path, target.path),
        delete: () => rmSync(path),
      };
    });
  }
  return { root, open };
}

test("a letter draft survives reopening with its original retry key, strokes, paper, lock and attachment", (t) => {
  const { open } = fixture(t);
  const key = draftKey("a", "night");
  const draft = {
    request: "retry-1",
    title: "하루 끝",
    body: "오늘 고마웠어요.".repeat(300),
    day: "2026-11-25",
    strokes: [
      {
        c: "ink",
        w: 2,
        p: [
          [0, 0, 0],
          [1, 1, 30],
        ],
      },
    ],
    hand: "hand",
    paper: "lined",
    attached: "p-1",
    lock: { lock: "hard" },
  };
  open().save(key, draft);
  assert.deepEqual(open().read(key), draft);
  open().save(key, { ...draft, body: "고친 편지" });
  assert.equal(open().read(key).request, draft.request);
  assert.equal(open().read(key).body, "고친 편지");
});

test("a member cannot pick up another member's draft, and clearing one composer preserves the others", (t) => {
  const { open } = fixture(t);
  const kinds = ["night", "scheduled", "edit-id", "reply-id", "photo-id"];
  const storage = open();
  for (const kind of kinds) storage.save(draftKey("a", kind), { kind });
  for (const kind of kinds)
    assert.equal(storage.has(draftKey("b", kind)), false);
  storage.remove(draftKey("a", "night"));
  assert.equal(open().has(draftKey("a", "night")), false);
  for (const kind of kinds.slice(1))
    assert.deepEqual(open().read(draftKey("a", kind)), { kind });
});

test("a draft interrupted during replacement is recoverable and clearing it removes staging as well", (t) => {
  const { root, open } = fixture(t);
  const key = draftKey("a", "scheduled");
  open().save(key, { title: "이전" });
  writeFileSync(join(root, key + ".next"), '{"bad":');
  assert.deepEqual(open().read(key), { title: "이전" });
  writeFileSync(join(root, key + ".next"), JSON.stringify({ title: "최종" }));
  rmSync(join(root, key + ".json"));
  assert.deepEqual(open().read(key), { title: "최종" });
  open().remove(key);
  assert.equal(open().read(key), null);
});
