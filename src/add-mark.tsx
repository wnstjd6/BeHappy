import React, { useState } from "react";
import { View } from "react-native";
import { Text } from "./typography";
import { keyForWrite, useRoom, type Space } from "./data";
import { DateField } from "./date-field";
import { Button, Entry, Sheet, styles, useSubmit } from "./ui";

export function AddMark({
  day: initial,
  mark,
  close,
}: {
  day?: string;
  // Given, the sheet edits this mark instead of adding one.
  mark?: Space["marks"][number];
  close: () => void;
}) {
  const { data, write } = useRoom();
  const partner = data?.members.find((m) => m.id !== data.me);
  const [title, setTitle] = useState(mark?.title ?? "");
  const [day, setDay] = useState(mark?.day ?? initial ?? data?.today ?? "");
  const [yearly, setYearly] = useState(mark ? !!mark.yearly : true);
  const [request] = useState(keyForWrite);
  const { busy, run } = useSubmit();
  return (
    <Sheet
      title={mark ? "기념일 고치기" : "기념일 추가"}
      onClose={() => !busy && close()}
    >
      <Entry
        label="이름"
        accessibilityLabel="기념일 이름"
        placeholder={"예: " + (partner?.name ?? "미주") + " 생일"}
        maxLength={30}
        value={title}
        onChangeText={setTitle}
      />
      <DateField label="날짜" value={day} onChange={setDay} />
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
            if (mark)
              await write("/marks/" + mark.id, { title, day, yearly }, "PUT");
            else await write("/marks", { title, day, yearly, request });
            close();
          })
        }
      />
    </Sheet>
  );
}
