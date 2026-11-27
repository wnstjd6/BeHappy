import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SymbolView } from "expo-symbols";
import { asDate, memberName, unread, useRoom, type Letter } from "./data";
import { Who } from "./day-log";
import { lockNote } from "./letter-lock";
import { Text } from "./typography";
import { color, hand, styles } from "./ui";

const monthDay = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
});
const yearMonthDay = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric",
  month: "long",
  day: "numeric",
});

// One compact line per letter: who, title or first line, and the day.
export function LetterRow({
  letter: l,
  onPress,
}: {
  letter: Letter;
  onPress?: () => void;
}) {
  const { data } = useRoom();
  const dateLabel = (
    l.opensOn.slice(0, 4) === data!.today.slice(0, 4) ? monthDay : yearMonthDay
  ).format(asDate(l.opensOn));
  const sealed = l.opensOn > data!.today || !!lockNote(l);
  const canOpen =
    l.author === data!.me || l.opensOn <= data!.today || !!lockNote(l);
  const from = memberName(data!, l.author);
  const fresh = unread(l, data!.me);
  const headline =
    l.title ||
    (sealed
      ? "봉인된 편지"
      : (l.body ?? "").split("\n")[0] || (l.hand ? "손글씨 편지" : "편지"));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${fresh ? "읽지 않은 " : ""}${from}의 편지 ${headline}, ${sealed ? (lockNote(l) ?? dateLabel + "에 열려요") : dateLabel}`}
      disabled={!canOpen || !onPress}
      accessibilityState={{ disabled: !canOpen || !onPress }}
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
            ? (lockNote(l) ?? `${dateLabel}에 열려요`)
            : l.author === data!.me
              ? "내가 보낸 편지"
              : `${from}님이 보낸 편지`}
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
