import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../src/typography";
import { useRoom, type Space } from "../src/data";
import { EditSince } from "../src/edit-since";
import { AddMark } from "../src/add-mark";
import { EditProfile } from "../src/rename-space";
import { spoken } from "../src/date-field";
import { between, milestones, nextBirthday, inYear } from "../src/milestones";
import { Button, Card, Hint, Screen, color, radius, styles } from "../src/ui";

type Tab = "ours" | "birthdays" | "marks";
type Row = {
  key: string;
  title: string;
  date: string;
  days: number;
  note?: string;
  onPress?: () => void;
  // Replaces the date line, e.g. a birthday shows the birth date itself.
  line?: string;
  // The "today" line inside 우리 날, counting days together.
  today?: boolean;
};
// TheDayBefore style: D-day ahead, D+ for days gone by.
const dday = (days: number) =>
  days > 0 ? "D−" + days : days < 0 ? "D+" + -days : "D-DAY";

function Rows({ rows }: { rows: Row[] }) {
  // The first day still ahead is the one to look at.
  const next = rows.findIndex((r) => r.days >= 0 && !r.today);
  return (
    <Card>
      {rows.map((r, i) => (
        <Pressable
          key={r.key}
          accessibilityRole={r.onPress ? "button" : undefined}
          accessibilityLabel={`${r.title}, ${spoken(r.date)}, ${dday(r.days)}`}
          onPress={r.onPress}
          style={[ui.row, i > 0 && ui.rule]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              style={[styles.bold, r.days < 0 && ui.past, r.today && ui.now]}
            >
              {r.title}
            </Text>
            <Text style={styles.hint}>
              {r.line ??
                spoken(r.date) + (r.note && !r.today ? ", " + r.note : "")}
            </Text>
          </View>
          <Text
            style={[ui.days, r.days < 0 && ui.past, i === next && ui.nextDays]}
          >
            {r.today ? r.note : dday(r.days)}
          </Text>
        </Pressable>
      ))}
    </Card>
  );
}

function Tabs({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const tabs: { key: Tab; label: string }[] = [
    { key: "ours", label: "우리 날" },
    { key: "birthdays", label: "생일" },
    { key: "marks", label: "직접 넣은 날" },
  ];
  return (
    <View style={ui.tabs} accessibilityRole="tablist">
      {tabs.map((t) => (
        <Pressable
          key={t.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === t.key }}
          onPress={() => onChange(t.key)}
          style={[ui.tab, tab === t.key && ui.tabOn]}
        >
          <Text style={[styles.bold, tab === t.key && { color: color.paper }]}>
            {t.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function Anniversaries() {
  const { data } = useRoom();
  const [tab, setTab] = useState<Tab>("ours");
  const [adding, setAdding] = useState(false);
  const [since, setSince] = useState(false);
  const [changing, setChanging] = useState<Space["marks"][number] | null>(null);
  const [profile, setProfile] = useState(false);
  if (!data) return null;
  const { today } = data;
  const together = between(today, data.since) + 1;
  const ours = (
    [
      ...milestones(data.since, today).map((m) => ({
        key: m.title,
        ...m,
        ...(m.date === data.since && {
          note: "눌러서 바꿔요",
          onPress: () => setSince(true),
        }),
      })),
      {
        key: "today",
        title: "오늘",
        date: today,
        days: 0,
        note: `${together}일째`,
        today: true,
      },
    ] as Row[]
  ).sort((a, b) => a.date.localeCompare(b.date) || (a.today ? -1 : 1));
  const birthdays: Row[] = data.members
    .filter((m) => m.birthday)
    .map((m) => {
      const b = nextBirthday(m.birthday, today);
      return {
        key: m.id,
        title: m.name + " 생일",
        date: b.date,
        days: b.days,
        line: `${m.birthday.slice(0, 4)}년 ${Number(m.birthday.slice(5, 7))}월 ${Number(m.birthday.slice(8))}일생, 이번에 만 ${b.age}살`,
        // Each person keeps their own birthday; mine opens here too.
        onPress: m.id === data.me ? () => setProfile(true) : undefined,
      };
    })
    .sort((a, b) => a.days - b.days);
  const marks: Row[] = data.marks
    .map((m) => {
      const year = Number(today.slice(0, 4));
      let date = m.day;
      if (m.yearly) {
        date = inYear(m.day, year);
        if (date < today) date = inYear(m.day, year + 1);
      }
      return {
        key: m.id,
        title: m.title,
        date,
        days: between(date, today),
        note: m.yearly ? "매년" : "한 번",
        onPress: () => setChanging(m),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  const rows = { ours, birthdays, marks }[tab];
  // The nearest day still ahead across every tab; days that fall together all show.
  const ahead = [...ours, ...birthdays, ...marks].filter(
    (r) => r.days >= 0 && !r.today,
  );
  const soonest = Math.min(...ahead.map((r) => r.days));
  const nexts = ahead.filter((r) => r.days === soonest);
  const next = nexts[0];
  const titles = [...new Set(nexts.map((r) => r.title))];
  // One day opens its sheet; several together just show.
  const press = nexts.length === 1 ? next.onPress : undefined;
  return (
    <Screen>
      {next && (
        <Pressable
          accessibilityRole={press ? "button" : undefined}
          accessibilityLabel={`다가오는 날, ${titles.join(", ")}, ${spoken(next.date)}, ${dday(next.days)}`}
          onPress={press}
          style={ui.hero}
        >
          <Text style={ui.heroLabel}>다가오는 날</Text>
          <Text style={ui.heroDays}>{dday(next.days)}</Text>
          {titles.map((t) => (
            <Text key={t} style={ui.heroTitle}>
              {t}
            </Text>
          ))}
          <Text style={styles.text}>{spoken(next.date)}</Text>
        </Pressable>
      )}
      <Tabs tab={tab} onChange={setTab} />
      {rows.length > 0 && <Rows rows={rows} />}
      {tab === "birthdays" && (
        <Hint>
          {birthdays.length
            ? "내 생일은 눌러서 고쳐요. 상대 생일은 상대가 설정에서 넣어요."
            : "아직 생일이 없어요. 설정의 '내 생일과 혈액형'에서 넣어 보세요."}
        </Hint>
      )}
      {tab === "marks" && (
        <>
          {!marks.length && (
            <Hint>처음 여행 간 날처럼 둘만의 날을 넣어 보세요.</Hint>
          )}
          <Button title="기념일 추가하기" onPress={() => setAdding(true)} />
        </>
      )}
      <Hint>
        만난 날을 1일째로 세요. 기념일 전날과 당일 아침 9시에 두 사람에게 알려
        드려요.
      </Hint>
      {adding && <AddMark close={() => setAdding(false)} />}
      {changing && <AddMark mark={changing} close={() => setChanging(null)} />}
      {since && <EditSince close={() => setSince(false)} />}
      {profile && <EditProfile close={() => setProfile(false)} />}
    </Screen>
  );
}

const ui = StyleSheet.create({
  hero: {
    backgroundColor: color.mint,
    borderRadius: radius.card,
    padding: 20,
    gap: 2,
  },
  heroLabel: { fontSize: 15, color: color.ink, fontWeight: "600" },
  heroDays: { fontSize: 40, fontWeight: "700", color: color.ink },
  heroTitle: { fontSize: 20, fontWeight: "700", color: color.ink },
  tabs: { flexDirection: "row", gap: 8 },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  tabOn: { backgroundColor: color.green, borderColor: color.green },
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
  nextDays: { fontSize: 18, color: color.heart },
  past: { color: color.muted },
  now: { color: color.green },
});
