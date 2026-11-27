import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SymbolView } from "expo-symbols";
import { Text } from "../src/typography";
import { useRoom, type Space } from "../src/data";
import { EditSince } from "../src/edit-since";
import { AddMark } from "../src/add-mark";
import { EditProfile } from "../src/rename-space";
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

// A torn-off calendar leaf: month on top, the day large.
function Leaf({ date }: { date: string }) {
  const [, month, day] = date.split("-").map(Number);
  return (
    <View style={ui.leaf}>
      <Text style={ui.leafMonth}>{month}월</Text>
      <Text style={ui.leafDay}>{day}</Text>
    </View>
  );
}

export default function Anniversaries() {
  const { data } = useRoom();
  const [adding, setAdding] = useState(false);
  const [since, setSince] = useState(false);
  const [profile, setProfile] = useState(false);
  const [changing, setChanging] = useState<Space["marks"][number] | null>(null);
  if (!data) return null;
  const me = data.members.find((m) => m.id === data.me)?.name;
  // Own marks open their sheet; my birthday opens the profile; the rest are fixed.
  const open = (e: Event) => {
    const mark = e.id && data.marks.find((m) => m.id === e.id);
    if (mark) return () => setChanging(mark);
    if (!e.id && e.title === me + " 생일") return () => setProfile(true);
    return undefined;
  };
  const note = (e: Event) => {
    const mark = e.id && data.marks.find((m) => m.id === e.id);
    if (mark) return mark.yearly ? "매년" : "한 번";
    if (e.title.endsWith(" 생일")) return "생일";
    return "";
  };
  const [next, ...rest] = data.upcoming;
  return (
    <Screen>
      {next && (
        <Pressable
          accessibilityRole={open(next) ? "button" : undefined}
          accessibilityLabel={`${next.title}, ${spoken(next.date)}, ${dday(next.days)}`}
          onPress={open(next)}
          style={ui.next}
        >
          <Text style={ui.nextLabel}>다가오는 날</Text>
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
                <Leaf date={e.date} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.bold}>{e.title}</Text>
                  {!!note(e) && <Hint>{note(e)}</Hint>}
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
      {profile && <EditProfile close={() => setProfile(false)} />}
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
  leaf: {
    width: 48,
    borderRadius: radius.photo,
    borderWidth: 1,
    borderColor: color.line,
    alignItems: "center",
    backgroundColor: color.paper,
  },
  leafMonth: {
    fontSize: 13,
    fontWeight: "600",
    color: color.muted,
    paddingTop: 4,
  },
  leafDay: {
    fontSize: 20,
    fontWeight: "700",
    color: color.ink,
    paddingVertical: 2,
  },
  days: { fontSize: 15, fontWeight: "700", color: color.ink },
});
