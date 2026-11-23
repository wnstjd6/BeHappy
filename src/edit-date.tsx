import React, { useState } from "react";
import { Alert, Pressable, ScrollView, Text } from "react-native";
import { useRoom, type DateLog } from "./data";
import {
  Button,
  Entry,
  Hint,
  Sheet,
  color,
  radius,
  styles,
  useSubmit,
} from "./ui";
import areas from "./areas.json";

export function EditDate({
  item,
  close,
}: {
  item: DateLog;
  close: () => void;
}) {
  const { write } = useRoom();
  const [first, setFirst] = useState(item.first);
  const [second, setSecond] = useState(item.second);
  const [area, setArea] = useState(item.area);
  const [day, setDay] = useState(item.day);
  const { busy, run } = useSubmit();
  function remove() {
    Alert.alert(
      "이 데이트 기록을 지울까요?",
      "두 사람의 평가도 함께 지워져요.",
      [
        { text: "취소", style: "cancel" },
        {
          text: "지우기",
          style: "destructive",
          onPress: () =>
            void run(async () => {
              await write("/dates/" + item.id, {}, "DELETE");
              close();
            }),
        },
      ],
    );
  }
  return (
    <Sheet title="데이트 기록 고치기" onClose={() => !busy && close()}>
      <Text style={styles.bold}>다녀온 곳</Text>
      <Entry
        accessibilityLabel="다녀온 곳"
        maxLength={80}
        value={first}
        onChangeText={setFirst}
      />
      <Text style={styles.bold}>이어서 간 곳</Text>
      <Entry
        accessibilityLabel="이어서 간 곳"
        maxLength={80}
        value={second}
        onChangeText={setSecond}
      />
      <Text style={styles.bold}>날짜</Text>
      <Entry
        accessibilityLabel="다녀온 날짜"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        value={day}
        onChangeText={setDay}
      />
      <Text style={styles.bold}>동네</Text>
      <Hint>지도에 핀이 놓일 동네예요.</Hint>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}
      >
        {["", ...Object.keys(areas)].map((a) => (
          <Pressable
            key={a || "none"}
            accessibilityRole="radio"
            accessibilityState={{ checked: area === a }}
            onPress={() => setArea(a)}
            style={{
              minHeight: 44,
              paddingHorizontal: 14,
              justifyContent: "center",
              borderRadius: radius.control,
              borderWidth: 1,
              borderColor: area === a ? color.green : color.line,
              backgroundColor: area === a ? color.green : color.paper,
            }}
          >
            <Text style={[styles.bold, area === a && { color: color.paper }]}>
              {a || "지도에 안 넣기"}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <Button
        title="고친 기록 저장"
        disabled={busy || !first.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(day)}
        onPress={() =>
          void run(async () => {
            await write(
              "/dates/" + item.id,
              { first, second, area, day },
              "PUT",
            );
            close();
          })
        }
      />
      <Button
        secondary
        title="이 기록 지우기"
        disabled={busy}
        onPress={remove}
      />
    </Sheet>
  );
}
