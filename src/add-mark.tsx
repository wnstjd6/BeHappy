import React, { useState } from "react";
import { Text, View } from "react-native";
import { keyForWrite, useRoom } from "./data";
import { Button, Entry, Sheet, styles, useSubmit } from "./ui";

export function AddMark({
  day: initial,
  close,
}: {
  day?: string;
  close: () => void;
}) {
  const { data, write } = useRoom();
  const partner = data?.members.find((m) => m.id !== data.me);
  const [title, setTitle] = useState("");
  const [day, setDay] = useState(initial ?? data?.today ?? "");
  const [yearly, setYearly] = useState(true);
  const [request] = useState(keyForWrite);
  const { busy, run } = useSubmit();
  return (
    <Sheet title="기념일 추가" onClose={() => !busy && close()}>
      <Text style={styles.bold}>이름</Text>
      <Entry
        accessibilityLabel="기념일 이름"
        placeholder={"예: " + (partner?.name ?? "미주") + " 생일"}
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
