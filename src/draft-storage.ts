import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import { draftFiles } from "./draft-files";
import { openDraft, sealDraft } from "./draft-cipher";
import type { Lock } from "./letter-lock";
import type { Paper, Stroke } from "./strokes";

export type LetterDraft = {
  request: string;
  body: string;
  title: string;
  day: string;
  lock: Lock;
  hand: "type" | "hand";
  strokes: Stroke[];
  paper: Paper;
  attached: string | null;
};

const nativeDrafts = draftFiles((name) => new File(Paths.document, name));

type StoredDraft = LetterDraft | { version: 1; box: string };
const writes = new Map<string, Promise<unknown>>();
function ordered<T>(key: string, task: () => Promise<T>) {
  const next = (writes.get(key) ?? Promise.resolve())
    .catch(() => {})
    .then(task);
  writes.set(key, next);
  const done = () => {
    if (writes.get(key) === next) writes.delete(key);
  };
  void next.then(done, done);
  return next;
}

function writeBox(key: string, box: string) {
  const value = { version: 1, box };
  if (Platform.OS === "web") localStorage.setItem(key, JSON.stringify(value));
  else nativeDrafts.save(key, value);
}
function readStored(key: string): StoredDraft | null {
  if (Platform.OS === "web")
    return JSON.parse(localStorage.getItem(key) || "null");
  const value = nativeDrafts.read<StoredDraft>(key);
  if (!value && nativeDrafts.has(key)) throw Error("초안 파일을 열 수 없어요.");
  return value;
}
export function readDraft(key: string) {
  return ordered(key, async () => {
    const stored = readStored(key);
    if (!stored) return null;
    if ("version" in stored)
      return JSON.parse(await openDraft(key, stored.box)) as LetterDraft;
    // Replace the old file only once its encrypted replacement is ready.
    if (typeof stored.request !== "string" || typeof stored.body !== "string")
      throw Error("초안 파일을 확인해 주세요.");
    writeBox(key, await sealDraft(key, JSON.stringify(stored)));
    return stored;
  });
}
export async function migrateLocalDrafts() {
  const names =
    Platform.OS === "web"
      ? Object.keys(localStorage)
      : Paths.document.list().map((f) => f.name);
  const ids = new Set(
    names
      .filter(
        (name) =>
          name.startsWith("behappy-letter-") &&
          (Platform.OS === "web" || /\.(json|next)$/.test(name)),
      )
      .map((name) =>
        Platform.OS === "web" ? name : name.replace(/\.(json|next)$/, ""),
      ),
  );
  for (const id of ids) {
    try {
      const value = readStored(id);
      if (value && !("version" in value)) await readDraft(id);
    } catch {
      // Preserve an unreadable source. Opening its composer offers a retry.
    }
  }
}
export function saveDraft(key: string, draft: LetterDraft | null) {
  return ordered(key, async () => {
    if (draft) writeBox(key, await sealDraft(key, JSON.stringify(draft)));
    else if (Platform.OS === "web") localStorage.removeItem(key);
    else nativeDrafts.remove(key);
    listeners.forEach((listener) => listener());
  });
}

const listeners = new Set<() => void>();
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function hasDraft(key: string) {
  return Platform.OS === "web"
    ? !!globalThis.localStorage?.getItem(key)
    : nativeDrafts.has(key);
}
