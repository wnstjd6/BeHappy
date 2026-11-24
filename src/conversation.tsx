import { familiar } from "./data";
import React, { useState } from "react";
import { Button, Card, H, Hint, P, Sheet } from "./ui";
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
        <Hint>
          같은 상황에서 우리는 어떤 쪽일까요? 한 대의 휴대폰으로 번갈아 골라
          보세요.
        </Hint>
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
              <H>이제 {familiar(players[1])} 차례예요</H>
              <Hint>첫 선택은 가려 두었어요. 휴대폰을 건네주세요.</Hint>
              <Button
                title="휴대폰을 받았어요"
                onPress={() => setPassed(true)}
              />
            </Card>
          ) : answers.length < 2 ? (
            <Card>
              <H>{familiar(players[answers.length])}의 선택은?</H>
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
