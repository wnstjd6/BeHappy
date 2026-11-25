import React, { useState } from "react";
import { Alert, View } from "react-native";
import { Text } from "../src/typography";
import { useRoom } from "../src/data";
import { EditSince } from "../src/edit-since";
import { AddMark } from "../src/add-mark";
import {
  Button,
  Card,
  H,
  Hint,
  Screen,
  color,
  styles,
  useSubmit,
} from "../src/ui";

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
