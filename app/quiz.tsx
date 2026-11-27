import React, { useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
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
            minHeight: 44,
            justifyContent: "center",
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

function Item({
  q,
  partner,
  expanded,
  onOpen,
}: {
  q: QuizItem;
  partner: string;
  expanded: boolean;
  onOpen: () => void;
}) {
  const { write } = useRoom();
  const [self, setSelf] = useState<number | null>(null);
  const [guess, setGuess] = useState<number | null>(null);
  const { busy, run } = useSubmit();
  if (!expanded) {
    const status =
      q.partner && q.mine
        ? "결과 보기"
        : q.mine
          ? "상대 답변 기다리는 중"
          : q.waiting
            ? "상대가 먼저 답했어요"
            : "아직 답하지 않은 질문";
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: false }}
        accessibilityLabel={q.prompt + ", " + status}
        onPress={onOpen}
        style={{
          minHeight: 52,
          justifyContent: "center",
          gap: 3,
          borderBottomWidth: 1,
          borderBottomColor: color.line,
          paddingVertical: 8,
        }}
      >
        <Text style={styles.bold}>{q.prompt}</Text>
        <Text style={styles.hint}>{status}</Text>
      </Pressable>
    );
  }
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
  const scroll = useRef<ScrollView>(null);
  const [selected, setSelected] = useState<number | null>(null);
  if (!data) return null;
  const active =
    selected ?? (data.quiz.find((q) => !q.mine) ?? data.quiz[0])?.item;
  const partner = data.members.find((m) => m.id !== data.me)?.name ?? "상대";
  const done = data.quiz.filter((q) => q.partner);
  const score = done.filter((q) => q.mine!.guess === q.partner!.self).length;
  return (
    <Screen scrollRef={scroll}>
      <Hint>
        {done.length
          ? `함께 연 ${done.length}문제 중 ${score}개를 맞혔어요.`
          : "나에 대한 답과 상대에 대한 예상을 골라 주세요. 둘 다 답하면 함께 열려요."}
      </Hint>
      {[
        ...data.quiz.filter((q) => q.item === active),
        ...data.quiz.filter((q) => q.item !== active),
      ].map((q) => (
        <Item
          key={q.item}
          q={q}
          partner={partner}
          expanded={q.item === active}
          onOpen={() => {
            setSelected(q.item);
            scroll.current?.scrollTo({ y: 0, animated: false });
          }}
        />
      ))}
    </Screen>
  );
}
