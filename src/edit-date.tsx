import React, { useState } from "react";
import { Alert } from "react-native";
import { Text } from "./typography";
import { useRoom, type DateLog } from "./data";
import { DateField } from "./date-field";
import { Button, Entry, Hint, Sheet, styles, useSubmit } from "./ui";
import { areaName } from "./date-pins";
import { RegionSearch } from "./region-search";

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
      <Entry
        label="다녀온 곳"
        accessibilityLabel="다녀온 곳"
        maxLength={80}
        value={first}
        onChangeText={setFirst}
      />
      <Entry
        label="이어서 간 곳"
        accessibilityLabel="이어서 간 곳"
        maxLength={80}
        value={second}
        onChangeText={setSecond}
      />
      <DateField label="날짜" value={day} onChange={setDay} />
      <Text style={styles.bold}>동네</Text>
      <Hint>
        {area
          ? `지도에 ${areaName(area)}로 표시돼요.`
          : "동네를 고르면 지도에 핀이 생겨요."}
      </Hint>
      {!!area && (
        <Button secondary title="지도에 안 넣기" onPress={() => setArea("")} />
      )}
      <RegionSearch
        // Keep "서울 마포구 망원동"; drop lot numbers from place results.
        onPick={(r) =>
          setArea(
            r.address
              .split(" ")
              .filter((t) => !/\d/.test(t))
              .join(" ")
              .slice(0, 40),
          )
        }
      >
        {null}
      </RegionSearch>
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
