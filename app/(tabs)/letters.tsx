import { Bookmarks } from "../../src/couple-extras";
import { useDraftExists } from "../../src/letter-drafts";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../src/typography";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  request,
  asDate,
  memberName,
  unread,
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
import { Who } from "../../src/day-log";
import { lockNote } from "../../src/letter-lock";
import { Image } from "react-native";

const day = (key: string) =>
  asDate(key).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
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
  const [results, setResults] = useState<{ q: string; ids: string[] } | null>(
    null,
  );
  const q = query.trim().slice(0, 200);
  useEffect(() => {
    let live = true;
    if (!q) {
      setResults(null);
      return;
    }
    const timer = setTimeout(() => {
      void request("/letters/search?q=" + encodeURIComponent(q), token)
        .then((r) => {
          if (live) setResults({ q, ids: r.ids });
        })
        .catch(() => {
          if (live) setResults(null);
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, token, data?.letters]);
  if (!data) return null;
  const partner = data.members.find((m) => m.id !== data.me)?.name ?? "너";
  // Every word must appear in the title, the opened text or the writer's name.
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = data.letters.filter(
    (l) =>
      (filter === "받은 편지"
        ? l.author !== data.me
        : filter === "보낸 편지"
          ? l.author === data.me
          : true) &&
      ((results?.q === q && results.ids.includes(l.id)) ||
        words.every((w) =>
          [l.title, l.body ?? "", memberName(data, l.author)]
            .join(" ")
            .toLowerCase()
            .includes(w),
        )),
  );
  const waits = (l: Letter) => l.opensOn > data.today || !!lockNote(l);
  const waiting = shown.filter(waits);
  // Opened letters, newest first, grouped by month so a long history stays easy to scan.
  const months = new Map<string, Letter[]>();
  for (const l of shown.filter((l) => !waits(l)))
    months.set(l.opensOn.slice(0, 7), [
      ...(months.get(l.opensOn.slice(0, 7)) ?? []),
      l,
    ]);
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
            <Row
              key={l.id}
              letter={l}
              sealed
              // A condition letter is opened from its own sheet by the partner.
              onPress={
                l.author === data.me || lockNote(l)
                  ? () => setSelected(l)
                  : undefined
              }
            />
          ))}
        </View>
      )}
      {[...months].map(([month, list]) => (
        <View key={month} style={box.group}>
          <Text style={box.month}>
            {Number(month.slice(0, 4))}년 {Number(month.slice(5))}월
          </Text>
          {list.map((l) => (
            <Row key={l.id} letter={l} onPress={() => setSelected(l)} />
          ))}
        </View>
      ))}
      {!!data.letters.length && !shown.length && (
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

// One compact line per letter: who, title or first line, and the day.
function Row({
  letter: l,
  sealed = false,
  onPress,
}: {
  letter: Letter;
  sealed?: boolean;
  onPress?: () => void;
}) {
  const { data } = useRoom();
  const from = memberName(data!, l.author);
  const fresh = unread(l, data!.me);
  const headline =
    l.title ||
    (sealed
      ? "봉인된 편지"
      : (l.body ?? "").split("\n")[0] || (l.hand ? "손글씨 편지" : ""));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${fresh ? "읽지 않은 " : ""}${from}의 편지 ${headline}, ${sealed ? (lockNote(l) ?? day(l.opensOn) + "에 열려요") : day(l.opensOn)}`}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [box.row, pressed && { opacity: 0.7 }]}
    >
      <Who id={l.author} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={[styles.row, { justifyContent: "flex-start", gap: 6 }]}>
          {fresh && <View style={box.dot} />}
          {!!l.replyTo && (
            <SymbolView
              name={{ ios: "arrowshape.turn.up.left", android: "reply" }}
              size={13}
              accessibilityLabel="답장"
              tintColor={color.muted}
            />
          )}
          <Text style={[styles.bold, { flexShrink: 1 }]} numberOfLines={1}>
            {headline}
          </Text>
          {!!l.photo && (
            <SymbolView
              name={{ ios: "photo", android: "image" }}
              size={14}
              accessibilityLabel="사진 있음"
              tintColor={color.muted}
            />
          )}
        </View>
        <Text style={styles.hint}>
          {sealed
            ? (lockNote(l) ?? `${day(l.opensOn)}에 열려요`)
            : `From. ${from}`}
        </Text>
      </View>
      {sealed ? (
        <SymbolView
          name={{ ios: "lock.fill", android: "lock" }}
          size={15}
          tintColor={color.green}
        />
      ) : (
        <Text style={box.date}>
          {Number(l.opensOn.slice(5, 7))}/{Number(l.opensOn.slice(8))}
        </Text>
      )}
    </Pressable>
  );
}

const box = StyleSheet.create({
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: color.heart },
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
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  date: { fontFamily: hand, fontSize: 21, color: color.ink },
});
