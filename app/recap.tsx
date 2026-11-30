import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { Text } from "../src/typography";
import { SymbolView } from "expo-symbols";
import { localDay, useRoom } from "../src/data";
import { Card, H, Hint, Pic, Screen, color, radius, styles } from "../src/ui";

function shift(period: string, n: number) {
  if (period.length === 4) return String(Number(period) + n);
  const [y, m] = period.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}

export default function Recap() {
  const { data } = useRoom();
  const [period, setPeriod] = useState(() => {
    // Early in a month, last month is the one worth looking back on.
    const today = data?.today ?? "";
    return Number(today.slice(8)) <= 7
      ? shift(today.slice(0, 7), -1)
      : today.slice(0, 7);
  });
  const [lastMonth, setLastMonth] = useState(period.slice(5));
  if (!data) return null;
  const inside = (day: string) => day.startsWith(period);
  const dates = data.dates.filter((d) => inside(d.day));
  const firstVisit = new Map<string, string>();
  for (const d of [...data.dates].reverse())
    if (d.area && !firstVisit.has(d.area)) firstVisit.set(d.area, d.day);
  const newAreas = [...firstVisit].filter(([, day]) => inside(day));
  const photos = data.photos.filter((p) => inside(p.day));
  const letters = data.letters.filter((l) =>
    inside(localDay(l.createdAt, data.zone)),
  );
  const answered = data.questions.filter((q) => q.unlocked && inside(q.day));
  const words = data.expressions.filter((e) => inside(e.day));
  const counts = new Map<string, number>();
  for (const d of dates)
    if (d.area) counts.set(d.area, (counts.get(d.area) ?? 0) + 1);
  const favorite = [...counts].sort((a, b) => b[1] - a[1])[0];
  const label =
    period.length === 4
      ? period + "년"
      : Number(period.slice(0, 4)) + "년 " + Number(period.slice(5)) + "월";
  const stats: [string, number, string][] = [
    ["데이트", dates.length, "번"],
    ["새로 간 동네", newAreas.length, "곳"],
    ["함께 남긴 사진", photos.length, "장"],
    ["주고받은 편지", letters.length, "통"],
    ["함께 답한 질문", answered.length, "개"],
    ["새로 생긴 우리 말", words.length, "개"],
  ];
  const arrow = (n: number, name: "chevron.left" | "chevron.right") => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={n < 0 ? "이전" : "다음"}
      onPress={() => setPeriod(shift(period, n))}
      style={{
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: color.line,
        backgroundColor: color.paper,
      }}
    >
      <SymbolView
        name={{
          ios: name,
          android: n < 0 ? "chevron_left" : "chevron_right",
        }}
        size={18}
        tintColor={color.ink}
      />
    </Pressable>
  );
  return (
    <Screen>
      <View style={styles.row}>
        {arrow(-1, "chevron.left")}
        <H>{label}</H>
        {arrow(1, "chevron.right")}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (period.length === 4) setPeriod(period + "-" + lastMonth);
          else {
            setLastMonth(period.slice(5));
            setPeriod(period.slice(0, 4));
          }
        }}
        style={{ minHeight: 44, justifyContent: "center" }}
      >
        <Text
          style={[styles.bold, { color: color.green, textAlign: "center" }]}
        >
          {period.length === 4 ? "월별로 보기" : "한 해 전체 보기"}
        </Text>
      </Pressable>
      <Card>
        {stats.map(([name, value, unit]) => (
          <View key={name} style={styles.row}>
            <Text style={styles.text}>{name}</Text>
            <Text style={styles.bold}>
              {value}
              {unit}
            </Text>
          </View>
        ))}
      </Card>
      {(favorite || newAreas.length > 0) && (
        <Card>
          {favorite && (
            <Text style={styles.text}>
              가장 자주 간 곳은 {favorite[0]}이었어요.
            </Text>
          )}
          {newAreas.length > 0 && (
            <Text style={styles.text}>
              처음 가 본 동네: {newAreas.map(([a]) => a).join(", ")}
            </Text>
          )}
        </Card>
      )}
      {photos.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {photos.slice(0, 9).map((p) => (
            <Pic key={p.id} photo={p} style={{ width: "31%" }} />
          ))}
        </View>
      ) : (
        <Hint>이 기간에는 남긴 사진이 없어요.</Hint>
      )}
    </Screen>
  );
}
