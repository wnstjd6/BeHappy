import { useCallback, useRef } from "react";
import { Alert } from "react-native";
import { useFocusEffect } from "expo-router";

// Builds made before expo-updates was added lack its native module, and importing it throws.
const Updates: typeof import("expo-updates") | null = (() => {
  try {
    return require("expo-updates");
  } catch {
    return null;
  }
})();

// Asks only while home is on screen, so a letter in progress is never cut off.
function Prompt({ updates }: { updates: typeof import("expo-updates") }) {
  const { isUpdatePending, downloadedUpdate } = updates.useUpdates();
  const asked = useRef<string | null>(null);
  const id = isUpdatePending ? (downloadedUpdate?.updateId ?? null) : null;
  useFocusEffect(
    useCallback(() => {
      if (!id || asked.current === id) return;
      asked.current = id;
      Alert.alert("새 버전이 준비됐어요", "지금 다시 시작해서 적용할까요?", [
        { text: "나중에", style: "cancel" },
        { text: "다시 시작", onPress: () => void updates.reloadAsync() },
      ]);
    }, [id, updates]),
  );
  return null;
}

export function UpdatePrompt() {
  return Updates ? <Prompt updates={Updates} /> : null;
}
