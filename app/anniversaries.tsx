import React, { useState } from "react";
import { Alert, Text, View } from "react-native";
import { keyForWrite, useRoom } from "../src/data";
import {
  Button,
  Card,
  Entry,
  H,
  Hint,
  Screen,
  Sheet,
  color,
  styles,
  useSubmit,
} from "../src/ui";

function AddMark({ close }: { close: () => void }) {
  const { data, write } = useRoom();
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(data?.today ?? "");
  const [yearly, setYearly] = useState(true);
  const [request] = useState(keyForWrite);
  const { busy, run } = useSubmit();
  return (
    <Sheet title="기념일 추가" onClose={() => !busy && close()}>
      <Text style={styles.bold}>이름</Text>
      <Entry
        accessibilityLabel="기념일 이름"
        placeholder="예시 · 이든 생일"
        maxLength={30}
        value={title}
        onChangeText={setTitle}
      />
      <Text style={styles.bold}>날짜</Text>
      <Entry
        accessibilityLabel="기념일 날짜"
        placeholder="2026-12-24"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        value={day}
        onChangeText={setDay}
      />
      <View style={[styles.row, { gap: 8 }]}>
        <View style={{ flex: 1 }}>
          <Button
            secondary={!yearly}
            title="매년"
            onPress={() => setYearly(true)}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            secondary={yearly}
            title="한 번만"
            onPress={() => setYearly(false)}
          />
        </View>
      </View>
      <Button
        title="기념일 저장"
        disabled={busy || !title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(day)}
        onPress={() =>
          void run(async () => {
            await write("/marks", { title, day, yearly, request });
            close();
          })
        }
      />
    </Sheet>
  );
}

function EditSince({ close }: { close: () => void }) {
  const { data, write } = useRoom();
  const [since, setSince] = useState(data?.since ?? "");
  const { busy, run } = useSubmit();
  return (
    <Sheet title="처음 만난 날" onClose={() => !busy && close()}>
      <Entry
        accessibilityLabel="처음 만난 날짜"
        placeholder="2025-03-01"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        value={since}
        onChangeText={setSince}
      />
      <Hint>
        바꾸면 만난 날짜와 100일, 주년 기념일이 두 사람 모두에게 새로 계산돼요.
      </Hint>
      <Button
        title="날짜 저장"
        disabled={busy || !/^\d{4}-\d{2}-\d{2}$/.test(since)}
        onPress={() =>
          void run(async () => {
            await write("/room/since", { since }, "PUT");
            close();
          })
        }
      />
    </Sheet>
  );
}

export default function Anniversaries() {
  const { data, write } = useRoom();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const { busy, run } = useSubmit();
  if (!data) return null;
  function remove(id: string, title: string) {
    Alert.alert(
      "‘" + title + "’을 지울까요?",
      "두 사람의 기념일에서 함께 지워져요.",
      [
        { text: "취소", style: "cancel" },
        {
          text: "지우기",
          style: "destructive",
          onPress: () => void run(() => write("/marks/" + id, {}, "DELETE")),
        },
      ],
    );
  }
  return (
    <Screen>
      <Card>
        <View style={styles.row}>
          <View style={{ gap: 4, flex: 1 }}>
            <Text style={styles.bold}>처음 만난 날</Text>
            <Text style={styles.text}>{data.since}</Text>
          </View>
          <Button secondary title="바꾸기" onPress={() => setEditing(true)} />
        </View>
      </Card>
      <Hint>기념일 전날과 당일 아침 9시에 두 사람에게 알려 드려요.</Hint>
      <Button title="기념일 추가하기" onPress={() => setAdding(true)} />
      {data.upcoming.map((event) => (
        <Card key={(event.id ?? event.title) + event.date}>
          <View style={styles.row}>
            <View style={{ gap: 4, flex: 1 }}>
              <H>{event.title}</H>
              <Hint>{event.date}</Hint>
            </View>
            <Text style={[styles.bold, { color: color.ink }]}>
              {event.days ? "D−" + event.days : "D-DAY"}
            </Text>
          </View>
          {event.id && (
            <Button
              secondary
              title="지우기"
              disabled={busy}
              onPress={() => remove(event.id!, event.title)}
            />
          )}
        </Card>
      ))}
      {adding && <AddMark close={() => setAdding(false)} />}
      {editing && <EditSince close={() => setEditing(false)} />}
    </Screen>
  );
}
