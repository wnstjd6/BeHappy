import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Alert, AppState } from "react-native";
import { draftKey } from "./draft-files";
import {
  hasDraft,
  readDraft,
  saveDraft,
  subscribe,
  type LetterDraft,
} from "./draft-storage";
export function useDraftExists(member: string | undefined, kind: string) {
  return useSyncExternalStore(
    subscribe,
    () => {
      if (!member) return false;
      const key = draftKey(member, kind);
      return hasDraft(key);
    },
    () => false,
  );
}

export function useLetterDraft(key: string, initial: () => LetterDraft) {
  const [restored, setRestored] = useState(false);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState(initial);
  const current = useRef(draft);
  const pending = useRef(false);
  const [edited, setEdited] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    let active = true;
    setLoadState("loading");
    void readDraft(key)
      .then((value) => {
        if (!active) return;
        if (value) {
          current.current = value;
          setDraft(value);
          setRestored(true);
          setEdited(true);
        }
        setLoadState("ready");
      })
      .catch(() => {
        if (active) setLoadState("error");
      });
    return () => {
      active = false;
    };
  }, [key, attempt]);

  async function flush() {
    clearTimeout(timer.current);
    if (!pending.current) return true;
    const snapshot = current.current;
    try {
      await saveDraft(key, snapshot);
      if (snapshot === current.current) pending.current = false;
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

  async function closeWithDraft(close: () => void) {
    if (await flush()) close();
    else
      Alert.alert(
        "편지를 저장하지 못했어요",
        "기기 저장 공간을 확인하고 다시 닫아 주세요.",
      );
  }

  async function clear() {
    pending.current = false;
    clearTimeout(timer.current);
    await saveDraft(key, null);
    setEdited(false);
  }
  return {
    draft,
    update,
    clear,
    flush,
    closeWithDraft,
    edited,
    restored,
    loadState,
    retry: () => setAttempt((n) => n + 1),
  };
}
