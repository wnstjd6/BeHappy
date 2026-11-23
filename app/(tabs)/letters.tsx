import React, { useState } from "react";
import { Pressable, Text } from "react-native";
import { memberName, useRoom, type Letter } from "../../src/data";
import {
  Button,
  Card,
  H,
  Hint,
  P,
  Pic,
  Screen,
  Sheet,
  Title,
  styles,
} from "../../src/ui";
import { Compose } from "../../src/moments";
import { OpenLetter } from "../../src/open-letter";
export default function Letters() {
  const { data } = useRoom();
  const [mode, setMode] = useState<"night" | "special" | null>(null),
    [selected, setSelected] = useState<Letter | null>(null);
  if (!data) return null;
  return (
    <Screen>
      <Title>우리 편지함</Title>
      <Card peach>
        <H>오늘 끝에, 너에게</H>
        <Hint>오늘 얼굴을 보고도 못 했던 말이 있나요?</Hint>
        <Button title="밤 편지 쓰기" onPress={() => setMode("night")} />
      </Card>
      <Button
        secondary
        title="기념일에 열 편지 쓰기"
        onPress={() => setMode("special")}
      />
      <H>주고받은 편지</H>
      {!data.letters.length && <Hint>처음 건넨 편지가 여기에 남아요.</Hint>}
      {data.letters.map((l) => (
        <Pressable
          key={l.id}
          accessibilityRole="button"
          onPress={() => setSelected(l)}
        >
          <Card>
            <Hint>
              {memberName(data, l.author)} · {l.opensOn}
              {l.opensOn > data.today ? " 공개 예정" : ""}
            </Hint>
            <Text numberOfLines={2} style={styles.bold}>
              {l.body ?? "아직 봉인된 편지"}
            </Text>
          </Card>
        </Pressable>
      ))}
      {mode && (
        <Compose scheduled={mode === "special"} close={() => setMode(null)} />
      )}
      {selected && (
        <OpenLetter letter={selected} close={() => setSelected(null)} />
      )}
    </Screen>
  );
}
