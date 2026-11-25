import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "./typography";
import {
  Button,
  Card,
  H,
  Hint,
  P,
  Sheet,
  color,
  hand,
  radius,
  styles,
} from "./ui";
import topics from "./topics.json";

function shuffledTopics(previous?: number) {
  const order = topics.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order[0] === previous) [order[0], order[1]] = [order[1], order[0]];
  return order;
}

export function Conversation({
  first,
  second,
}: {
  first?: string;
  second?: string;
}) {
  const [open, setOpen] = useState(false);
  const [deck, setDeck] = useState(() => shuffledTopics());
  const [answers, setAnswers] = useState<number[]>([]);
  const [passed, setPassed] = useState(false);
  const players = [
    first ? first + "님" : "첫 번째 분",
    second ? second + "님" : "두 번째 분",
  ];
  const { situation, options, followUp } = topics[deck[0]];
  function next() {
    setDeck(deck.length > 1 ? deck.slice(1) : shuffledTopics(deck[0]));
    setAnswers([]);
    setPassed(false);
  }
  return (
    <>
      <Card>
        <H>대화주제 추천</H>
        {/* Two slightly overlapping choice cards: this or that. */}
        <View accessibilityLabel={"둘 중 하나: " + options.join(", 아니면 ")}>
          <View style={[pair.card, pair.back]}>
            <Text style={pair.mark}>B</Text>
            <Text style={styles.text} numberOfLines={2}>
              {options[1]}
            </Text>
          </View>
          <View style={[pair.card, pair.front]}>
            <Text style={pair.mark}>A</Text>
            <Text style={styles.text} numberOfLines={2}>
              {options[0]}
            </Text>
          </View>
        </View>
        <Button
          secondary
          title="밸런스 게임 열기"
          onPress={() => setOpen(true)}
        />
      </Card>
      {open && (
        <Sheet title="대화주제 추천" onClose={() => setOpen(false)}>
          <Card>
            <H>{situation}</H>
          </Card>
          {answers.length === 1 && !passed ? (
            <Card>
              <H>이제 {players[1]} 차례예요</H>
              <Hint>첫 선택은 가려 두었어요. 휴대폰을 건네주세요.</Hint>
              <Button
                title="휴대폰을 받았어요"
                onPress={() => setPassed(true)}
              />
            </Card>
          ) : answers.length < 2 ? (
            <Card>
              <H>{players[answers.length]}의 선택은?</H>
              {options.map((option, index) => (
                <Button
                  secondary
                  key={option}
                  title={option}
                  onPress={() => setAnswers([...answers, index])}
                />
              ))}
            </Card>
          ) : (
            <>
              <Card>
                <H>
                  {answers[0] === answers[1]
                    ? "같은 쪽을 골랐네요"
                    : "우리는 이렇게 다르네요"}
                </H>
                <P>
                  {players[0]} · {options[answers[0]]}
                </P>
                <P>
                  {players[1]} · {options[answers[1]]}
                </P>
              </Card>
              <Card>
                <Hint>이제 둘이 이야기해 보세요</Hint>
                <H>{followUp}</H>
              </Card>
            </>
          )}
          <Button secondary title="다른 대화주제 보기" onPress={next} />
        </Sheet>
      )}
    </>
  );
}

const pair = StyleSheet.create({
  card: {
    width: "82%",
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
  },
  back: {
    alignSelf: "flex-end",
    backgroundColor: color.cream,
    transform: [{ rotate: "3deg" }],
  },
  front: {
    marginTop: -14,
    backgroundColor: color.paper,
    transform: [{ rotate: "-2deg" }],
  },
  mark: { fontFamily: hand, fontSize: 24, color: color.green },
});
