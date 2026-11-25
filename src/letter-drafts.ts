import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Alert, AppState, Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import { draftFiles, draftKey } from "./draft-files";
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

function read(key: string): LetterDraft | null {
  if (Platform.OS === "web") {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }
  return nativeDrafts.read<LetterDraft>(key);
}

function store(key: string, draft: LetterDraft | null) {
  if (Platform.OS === "web") {
    if (draft) localStorage.setItem(key, JSON.stringify(draft));
    else localStorage.removeItem(key);
  } else if (draft) {
    nativeDrafts.save(key, draft);
  } else {
    nativeDrafts.remove(key);
  }
  listeners.forEach((listener) => listener());
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDraftExists(member: string | undefined, kind: string) {
  return useSyncExternalStore(
    subscribe,
    () => {
      if (!member) return false;
      const key = draftKey(member, kind);
      if (Platform.OS === "web") return !!globalThis.localStorage?.getItem(key);
      return nativeDrafts.has(key);
    },
    () => false,
  );
}

export function useLetterDraft(key: string, initial: () => LetterDraft) {
  const [restored] = useState(() => read(key));
  const [draft, setDraft] = useState(() => restored ?? initial());
  const current = useRef(draft);
  const pending = useRef(false);
  const [edited, setEdited] = useState(!!restored);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function flush() {
    clearTimeout(timer.current);
    if (!pending.current) return true;
    try {
      store(key, current.current);
      pending.current = false;
      return true;
    } catch {
      return false;
    }
  }

  function update(changes: Partial<LetterDraft>, userEdit = true) {
    current.current = { ...current.current, ...changes };
    setDraft(current.current);
    if (!userEdit) return;
    pending.current = true;
    setEdited(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 350);
  }

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") flush();
    });
    return () => {
      sub.remove();
      flush();
    };
  }, [key]);

  function closeWithDraft(close: () => void) {
    if (flush()) close();
    else
      Alert.alert(
        "편지를 저장하지 못했어요",
        "기기 저장 공간을 확인하고 다시 닫아 주세요.",
      );
  }

  function clear() {
    store(key, null);
    pending.current = false;
    clearTimeout(timer.current);
    setEdited(false);
  }
  return {
    draft,
    update,
    clear,
    flush,
    closeWithDraft,
    edited,
    restored: !!restored,
  };
}
