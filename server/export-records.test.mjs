import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

test("iOS export removes its temporary copy on completion, cancellation, error and next launch", async () => {
  const files = new Map();
  class Directory {
    constructor(parent, name) {
      this.uri = parent.uri + "/" + name;
      this.exists = true;
    }
    create() {}
    list() {
      return [...files.keys()]
        .filter((path) => path.slice(0, path.lastIndexOf("/")) === this.uri)
        .map((path) => new File(this, path.slice(path.lastIndexOf("/") + 1)));
    }
  }
  class File {
    constructor(dir, name) {
      this.name = name;
      this.uri = dir.uri + "/" + name;
    }
    get exists() {
      return files.has(this.uri);
    }
    write(value) {
      files.set(this.uri, value);
    }
    delete() {
      files.delete(this.uri);
    }
  }
  const cache = new Directory({ uri: "" }, "cache");
  let finish;
  const Share = {
    share: ({ url }) => {
      assert.ok(JSON.parse(files.get(url)).letters);
      clearStaleExports();
      assert.ok(files.has(url), "the active share keeps its file");
      return finish();
    },
  };
  globalThis.exportTest = { File, Directory, cache, Share };
  const sources = {
    "expo-file-system":
      "export const {File,Directory}=globalThis.exportTest; export const Paths={cache:globalThis.exportTest.cache};",
    "react-native":
      "export const Platform={OS:'ios'};export const {Share}=globalThis.exportTest;",
    "./data": "export const memberName=()=> '테스트';",
  };
  const hook = registerHooks({
    resolve(name, ctx, next) {
      return Object.hasOwn(sources, name)
        ? {
            url: "data:text/javascript," + encodeURIComponent(sources[name]),
            shortCircuit: true,
          }
        : next(name, ctx);
    },
  });
  let clearStaleExports, exportRecords;
  try {
    ({ clearStaleExports, exportRecords } = await import("../src/export.ts"));
  } finally {
    hook.deregister();
  }
  const unrelated = new File(cache, "leave-this.json");
  unrelated.write("sample");
  new File(cache, "BeHappy-2026-11-28.json").write("old export");
  new File(new Directory(cache, "behappy-exports"), "old.json").write(
    "interrupted export",
  );
  clearStaleExports();
  const data = { today: "2026-11-29", letters: [] };
  for (const action of ["sharedAction", "dismissedAction"]) {
    finish = () => Promise.resolve({ action });
    assert.equal((await exportRecords(data)).action, action);
    assert.deepEqual([...files.keys()], [unrelated.uri]);
  }
  finish = () => Promise.reject(Error("sharing unavailable"));
  await assert.rejects(exportRecords(data));
  assert.deepEqual([...files.keys()], [unrelated.uri]);
});
