import { letterText } from "../../src/letter-search";
import { Bookmarks } from "../../src/couple-extras";
import { useDraftExists } from "../../src/letter-drafts";
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../src/typography";
import { router, useLocalSearchParams } from "expo-router";
import {
  createLetterSearch,
  memberName,
  useRoom,
  type Letter,
} from "../../src/data";
import {
  Button,
  Entry,
  H,
  Hint,
  Screen,
  Title,
  color,
  hand,
  radius,
  styles,
} from "../../src/ui";
import { Compose } from "../../src/moments";
import { OpenLetter } from "../../src/open-letter";
import { Envelope } from "../../src/envelope";
import { LetterRow } from "../../src/letter-row";
import { groupRecords } from "../../src/group-records";
import { lockNote } from "../../src/letter-lock";
import { Image } from "react-native";

const filters = ["전체", "받은 편지", "보낸 편지"] as const;

export default function Letters() {
  const { data, token } = useRoom();
  const [mode, setMode] = useState<"night" | "special" | null>(null),
    [selected, setSelected] = useState<Letter | null>(null),
    [filter, setFilter] = useState<(typeof filters)[number]>("전체"),
    [query, setQuery] = useState("");
  const { id } = useLocalSearchParams<{ id?: string }>();
  useEffect(() => {
    if (!id || !data) return;
    const requested = data.letters.find((l) => l.id === id);
    if (requested) setSelected(requested);
    router.setParams({ id: undefined });
  }, [id, data]);
  const nightDraft = useDraftExists(data?.me, "night");
  const specialDraft = useDraftExists(data?.me, "scheduled");
  const q = query.trim().slice(0, 200);
  const searching = !!q;
  const findLetters = useMemo(
    () => (searching ? createLetterSearch(token) : null),
    [searching, token, data?.letters, data?.members],
  );
  const [results, setResults] = useState<{
    find: typeof findLetters;
    q: string;
    ids: Set<string>;
    failed?: boolean;
  } | null>(null);
  useEffect(() => {
    let live = true;
    if (!findLetters) {
      setResults(null);
      return;
    }
    const timer = setTimeout(() => {
      void findLetters(q)
        .then((ids) => {
          if (live) setResults({ find: findLetters, q, ids: new Set(ids) });
        })
        .catch(() => {
          if (live)
            setResults({ find: findLetters, q, ids: new Set(), failed: true });
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, findLetters]);
  if (!data) return null;
  const partner = data.members.find((m) => m.id !== data.me)?.name ?? "너";
  // Every word must appear in the title, the opened text or the writer's name.
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const result =
    results?.find === findLetters && results.q === q ? results : null;
  const shown = data.letters.filter((l) => {
    if (filter === "받은 편지" && l.author === data.me) return false;
    if (filter === "보낸 편지" && l.author !== data.me) return false;
    if (!words.length || result?.ids.has(l.id)) return true;
    const text = letterText(l, memberName(data, l.author));
    return words.every((w) => text.includes(w));
  });
  const waits = (l: Letter) => l.opensOn > data.today || !!lockNote(l);
  const waiting = shown.filter(waits);
  // Opened letters, newest first, grouped by month so a long history stays easy to scan.
  const months = groupRecords(
    shown.filter((l) => !waits(l)),
    (l) => l.opensOn.slice(0, 7),
  );
  return (
    <Screen>
      <Title>우리 편지함</Title>
      <Envelope
        note={"To. " + partner}
        label={nightDraft ? "쓰던 밤 편지 이어 쓰기" : "밤 편지 쓰기"}
        action={nightDraft ? "이어 쓰기" : "밤 편지 쓰기"}
        onPress={() => setMode("night")}
      />
      <Button
        secondary
        title={
          specialDraft ? "쓰던 기념일 편지 이어 쓰기" : "기념일에 열 편지 쓰기"
        }
        onPress={() => setMode("special")}
      />
      <Bookmarks open={setSelected} />
      <H>주고받은 편지</H>
      {!data.letters.length ? (
        <View style={box.empty}>
          <Image
            source={require("../../assets/bunny-piggy-waiting.png")}
            accessibilityLabel="첫 봉투를 기다리는 토끼와 돼지"
            style={box.waiting}
            resizeMode="contain"
          />
          <Hint>처음 건넨 편지가 여기에 남아요.</Hint>
        </View>
      ) : (
        <View style={[styles.row, { justifyContent: "flex-start", gap: 6 }]}>
          {filters.map((f) => (
            <Pressable
              key={f}
              accessibilityRole="radio"
              accessibilityState={{ checked: filter === f }}
              onPress={() => setFilter(f)}
              style={[box.tab, filter === f && box.tabOn]}
            >
              <Text
                style={[styles.bold, filter === f && { color: color.paper }]}
              >
                {f}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {!!data.letters.length && (
        <Entry
          accessibilityLabel="편지 찾기"
          placeholder="편지 찾기 (제목, 내용, 보낸 사람)"
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      )}
      {waiting.length > 0 && (
        <View style={box.group}>
          <Text style={box.month}>기다리는 편지</Text>
          {waiting.map((l) => (
            <LetterRow key={l.id} letter={l} onPress={() => setSelected(l)} />
          ))}
        </View>
      )}
      {[...months].map(([month, list]) => (
        <View key={month} style={box.group}>
          <Text style={box.month}>
            {Number(month.slice(0, 4))}년 {Number(month.slice(5))}월
          </Text>
          {list.map((l) => (
            <LetterRow key={l.id} letter={l} onPress={() => setSelected(l)} />
          ))}
        </View>
      ))}
      {q && result?.failed && (
        <Hint>본문을 불러오지 못해 제목과 미리보기에서 찾았어요.</Hint>
      )}
      {q && !result && <Hint>편지 본문에서 찾고 있어요.</Hint>}
      {!!data.letters.length && !shown.length && (!q || !!result) && (
        <Hint>
          {words.length
            ? `‘${query.trim()}’에 맞는 편지가 없어요.`
            : `아직 ${filter === "받은 편지" ? "받은" : "보낸"} 편지가 없어요.`}
        </Hint>
      )}
      {mode && (
        <Compose scheduled={mode === "special"} close={() => setMode(null)} />
      )}
      {selected && (
        <OpenLetter letter={selected} close={() => setSelected(null)} />
      )}
    </Screen>
  );
}

const box = StyleSheet.create({
  empty: { alignItems: "center", gap: 8, paddingVertical: 8 },
  waiting: { width: 240, height: 204 },
  tab: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: radius.control,
    backgroundColor: color.faint,
  },
  tabOn: { backgroundColor: color.green },
  group: {
    backgroundColor: color.cream,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  month: {
    fontFamily: hand,
    fontSize: 22,
    color: color.green,
    paddingVertical: 4,
  },
});
