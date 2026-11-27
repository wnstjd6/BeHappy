import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SymbolView } from "expo-symbols";
import { Text } from "../src/typography";
import { useRoom, type Space } from "../src/data";
import { EditSince } from "../src/edit-since";
import { AddMark } from "../src/add-mark";
import { spoken } from "../src/date-field";
import {
  Button,
  Card,
  H,
  Hint,
  Screen,
  color,
  radius,
  styles,
} from "../src/ui";

type Event = Space["upcoming"][number];
const dday = (days: number) => (days ? "D−" + days : "D-DAY");

export default function Anniversaries() {
  const { data } = useRoom();
  const [adding, setAdding] = useState(false);
  const [since, setSince] = useState(false);
  const [changing, setChanging] = useState<Space["marks"][number] | null>(null);
  if (!data) return null;
  // Birthdays from settings have no id: they are changed there, not here.
  const birthday = (e: Event) => !e.id && e.title.endsWith(" 생일");
  const open = (e: Event) => {
    const mark = e.id && data.marks.find((m) => m.id === e.id);
    return mark ? () => setChanging(mark) : undefined;
  };
  const note = (e: Event) => {
    const mark = e.id && data.marks.find((m) => m.id === e.id);
    if (mark) return mark.yearly ? "매년" : "한 번";
    return birthday(e) ? "생일, 설정에서 바꿔요" : "";
  };
  // Birthdays first, then the counted days, each nearest first.
  const [next, ...rest] = [
    ...data.upcoming.filter(birthday),
    ...data.upcoming.filter((e) => !birthday(e)),
  ];
  return (
    <Screen>
      {next && (
        <Pressable
          accessibilityRole={open(next) ? "button" : undefined}
          accessibilityLabel={`${next.title}, ${spoken(next.date)}, ${dday(next.days)}`}
          onPress={open(next)}
          style={ui.next}
        >
          <Text style={ui.nextLabel}>
            {birthday(next) ? "생일" : "다가오는 날"}
          </Text>
          <Text style={ui.nextDays}>{dday(next.days)}</Text>
          <Text style={ui.nextTitle}>{next.title}</Text>
          <Text style={styles.text}>{spoken(next.date)}</Text>
        </Pressable>
      )}
      {rest.length > 0 && (
        <Card>
          {rest.map((e, i) => {
            const press = open(e);
            return (
              <Pressable
                key={(e.id ?? e.title) + e.date}
                accessibilityRole={press ? "button" : undefined}
                accessibilityLabel={`${e.title}, ${spoken(e.date)}, ${dday(e.days)}`}
                onPress={press}
                style={[ui.row, i > 0 && ui.rule]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.bold}>{e.title}</Text>
                  <Text style={styles.hint}>
                    {spoken(e.date) + (note(e) ? ", " + note(e) : "")}
                  </Text>
                </View>
                <Text style={ui.days}>{dday(e.days)}</Text>
                {press && (
                  <SymbolView
                    name={{ ios: "chevron.right", android: "chevron_right" }}
                    size={14}
                    tintColor={color.muted}
                  />
                )}
              </Pressable>
            );
          })}
        </Card>
      )}
      <Button title="기념일 추가하기" onPress={() => setAdding(true)} />
      <Hint>
        기념일 전날과 당일 아침 9시에 두 사람에게 알려 드려요. 직접 넣은
        기념일은 눌러서 고치거나 지울 수 있어요.
      </Hint>
      <Card>
        <View style={styles.row}>
          <View style={{ gap: 4, flex: 1 }}>
            <H>처음 만난 날</H>
            <Text style={styles.text}>{spoken(data.since)}</Text>
          </View>
          <Button secondary title="바꾸기" onPress={() => setSince(true)} />
        </View>
      </Card>
      {adding && <AddMark close={() => setAdding(false)} />}
      {changing && <AddMark mark={changing} close={() => setChanging(null)} />}
      {since && <EditSince close={() => setSince(false)} />}
    </Screen>
  );
}

const ui = StyleSheet.create({
  next: {
    backgroundColor: color.mint,
    borderRadius: radius.card,
    padding: 20,
    gap: 2,
  },
  nextLabel: { fontSize: 15, color: color.ink, fontWeight: "600" },
  nextDays: { fontSize: 40, fontWeight: "700", color: color.ink },
  nextTitle: { fontSize: 20, fontWeight: "700", color: color.ink },
  row: {
    minHeight: 64,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line,
  },
  days: { fontSize: 15, fontWeight: "700", color: color.ink },
});
