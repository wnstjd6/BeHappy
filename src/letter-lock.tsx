import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./typography";
import { request as api, useRoom, type Letter } from "./data";
import { Button, Entry, Hint, color, radius, styles, useSubmit } from "./ui";

export type Lock = {
  lock: "" | "place" | "hard";
  place?: string;
  lat?: number;
  lng?: number;
};
type Found = { name: string; address: string; lat: number; lng: number };

// What a sealed condition letter waits for; null for a plain dated letter.
export function lockNote(l: Letter) {
  if (l.openedAt) return null;
  if (l.lock === "place") return `${l.place}에 가면 열려요`;
  if (l.lock === "hard") return "힘든 날 열어 보는 편지예요";
  return null;
}

const choices = [
  ["", "받자마자"],
  ["place", "그곳에 가면"],
  ["hard", "힘든 날에"],
] as const;

// A row of single-choice chips.
export function Choices<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
}) {
  return (
    <View
      style={[
        styles.row,
        { justifyContent: "flex-start", flexWrap: "wrap", gap: 6 },
      ]}
    >
      {options.map(([key, label]) => (
        <Pressable
          key={key}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === key }}
          onPress={() => onChange(key)}
          style={[pick.chip, value === key && pick.on]}
        >
          <Text style={[styles.bold, value === key && { color: color.paper }]}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function LockPicker({
  value,
  onChange,
}: {
  value: Lock;
  onChange: (v: Lock) => void;
}) {
  const { token } = useRoom(),
    { busy, run } = useSubmit(),
    [query, setQuery] = useState(""),
    [hits, setHits] = useState<Found[]>([]);
  return (
    <>
      <Text style={styles.bold}>언제 열어 볼까요</Text>
      <Choices
        value={value.lock}
        options={choices}
        onChange={(lock) => onChange({ lock })}
      />
      {value.lock === "place" &&
        (value.place ? (
          <View style={styles.row}>
            <Hint>{value.place} 근처 200m 안에서 열 수 있어요.</Hint>
            <Pressable
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => onChange({ lock: "place" })}
            >
              <Text style={[styles.bold, { color: color.green }]}>바꾸기</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Entry
                  value={query}
                  onChangeText={setQuery}
                  accessibilityLabel="편지가 열릴 장소"
                  placeholder="예: 연남동 그 카페, 한강공원"
                  returnKeyType="search"
                  onSubmitEditing={() => void find()}
                />
              </View>
              <Button
                secondary
                title="찾기"
                disabled={busy || !query.trim()}
                onPress={() => void find()}
              />
            </View>
            {hits.map((h) => (
              <Pressable
                key={h.name + h.address}
                accessibilityRole="button"
                onPress={() =>
                  onChange({
                    lock: "place",
                    place: h.name,
                    lat: h.lat,
                    lng: h.lng,
                  })
                }
                style={pick.hit}
              >
                <Text style={styles.bold}>{h.name}</Text>
                <Hint>{h.address}</Hint>
              </Pressable>
            ))}
          </>
        ))}
      {value.lock === "hard" && (
        <Hint>받는 사람이 마음이 지친 날 직접 꺼내 볼 수 있어요.</Hint>
      )}
    </>
  );
  function find() {
    return run(async () => {
      const q = new URLSearchParams({ query });
      const found = (await api("/places?" + q, token)) as Found[];
      if (!found.length)
        throw new Error("찾는 곳이 없어요. 가게 이름이나 동네를 넣어 보세요.");
      setHits(found.slice(0, 5));
    });
  }
}

const pick = StyleSheet.create({
  chip: {
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: "center",
  },
  on: { backgroundColor: color.green, borderColor: color.green },
  hit: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: color.line,
    gap: 2,
  },
});
