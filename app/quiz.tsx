import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { Text } from "../src/typography";
import { useRoom, type QuizItem } from "../src/data";
import {
  Button,
  Card,
  H,
  Hint,
  Screen,
  color,
  styles,
  useSubmit,
  radius,
} from "../src/ui";

function Choices({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: number | null;
  onChange: (v: number) => void;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {options.map((option, i) => (
        <Pressable
          key={option}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === i }}
          onPress={() => onChange(i)}
          style={{
            paddingVertical: 8,
            paddingHorizontal: 12,
            borderRadius: radius.control,
            borderWidth: 1,
            borderColor: value === i ? color.green : color.line,
            backgroundColor: value === i ? color.green : color.paper,
          }}
        >
          <Text style={{ color: value === i ? "#fff" : color.ink }}>
            {option}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function Item({ q, partner }: { q: QuizItem; partner: string }) {
  const { write } = useRoom();
  const [self, setSelf] = useState<number | null>(null);
  const [guess, setGuess] = useState<number | null>(null);
  const { busy, run } = useSubmit();
  if (q.mine && q.partner) {
    const right = q.mine.guess === q.partner.self;
    const known = q.partner.guess === q.mine.self;
    return (
      <Card>
        <H>{q.prompt}</H>
        <Hint>
          {partner}님은 ‘{q.options[q.partner.self]}’ · 나는 ‘
          {q.options[q.mine.self]}’
        </Hint>
        <Text style={styles.bold}>
          {right ? "내가 맞혔어요" : "내 예상은 빗나갔어요"} ·{" "}
          {known ? `${partner}님도 맞혔어요` : `${partner}님 예상은 빗나갔어요`}
        </Text>
      </Card>
    );
  }
  if (q.mine)
    return (
      <Card>
        <H>{q.prompt}</H>
        <Hint>{partner}님이 답하면 결과가 함께 열려요.</Hint>
      </Card>
    );
  return (
    <Card>
      <H>{q.prompt}</H>
      {q.waiting && <Hint>{partner}님은 이미 답했어요.</Hint>}
      <Text style={styles.bold}>나는</Text>
      <Choices options={q.options} value={self} onChange={setSelf} />
      <Text style={styles.bold}>{partner}님은 아마</Text>
      <Choices options={q.options} value={guess} onChange={setGuess} />
      <Button
        title="답 남기기"
        disabled={busy || self === null || guess === null}
        onPress={() =>
          void run(() => write("/quiz", { item: q.item, self, guess }, "PUT"))
        }
      />
    </Card>
  );
}

export default function Quiz() {
  const { data } = useRoom();
  if (!data) return null;
  const partner = data.members.find((m) => m.id !== data.me)?.name ?? "상대";
  const done = data.quiz.filter((q) => q.partner);
  const score = done.filter((q) => q.mine!.guess === q.partner!.self).length;
  return (
    <Screen>
      <Hint>
        {done.length
          ? `함께 연 ${done.length}문제 중 ${score}개를 맞혔어요.`
          : "나에 대한 답과 상대에 대한 예상을 골라 주세요. 둘 다 답하면 함께 열려요."}
      </Hint>
      {data.quiz.map((q) => (
        <Item key={q.item} q={q} partner={partner} />
      ))}
    </Screen>
  );
}
