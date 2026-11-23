import React, { useState } from "react";
import { Button, Card, H, Hint, P, Sheet } from "./ui";

const topics = [
  [
    "몇 달 만에 둘 다 비는 토요일이에요. 어떻게 보내고 싶어요?",
    "익숙한 동네에서 단골 코스 즐기기",
    "처음 가는 역에 내려 발길 닿는 대로 걷기",
    "둘이 함께라서 더 좋았던 건 익숙함이었나요, 새로움이었나요? 그날을 떠올려 보세요.",
  ],
  [
    "유난히 지친 날, 연인이 한 가지만 해 줄 수 있다면요?",
    "따뜻한 저녁을 차려 두고 쉴 시간 주기",
    "옆에 앉아 오늘 있었던 일 끝까지 들어 주기",
    "내가 어느 쪽을 바라는지 상대가 알아차릴 만한 작은 신호가 있을까요?",
  ],
  [
    "첫 데이트로 딱 한 번 돌아갈 수 있다면요?",
    "그날의 설렘을 기억 없이 다시 느끼기",
    "지금의 기억을 가지고 그날 못 한 말 건네기",
    "다시 느끼고 싶은 순간이나 꼭 건네고 싶은 말은 무엇인가요?",
  ],
  [
    "다음 한 달에 쓸 데이트 예산이 정해져 있다면요?",
    "기대하던 공연을 한 번 같이 보기",
    "매주 둘만의 소소한 저녁 차려 먹기",
    "한 번의 큰 추억과 자주 반복하는 습관 중 요즘 우리에게 더 필요한 건 뭘까요?",
  ],
  [
    "일 년 뒤의 우리에게 하나만 남길 수 있다면요?",
    "평범한 날을 담은 사진 서른 장",
    "오늘 마음을 솔직히 쓴 편지 한 통",
    "사진에 꼭 담고 싶은 장면과 편지에서 꼭 읽고 싶은 문장을 하나씩 말해 볼까요?",
  ],
  [
    "낯선 도시에서 둘에게 자유 시간이 세 시간 생겼어요.",
    "내가 좋아할 곳을 상대가 골라 주기",
    "상대가 아끼는 곳을 따라가 보기",
    "내가 좋아할 거라고 짐작한 장소와 상대가 실제로 떠올린 장소가 같을까요?",
  ],
  [
    "사소한 오해가 생겼는데 오늘은 둘 다 피곤해요.",
    "잠들기 전 십 분이라도 마주 앉아 이야기하기",
    "내일 이야기할 시간을 정하고 오늘은 푹 쉬기",
    "기다리는 사람도, 말을 고르는 사람도 안심할 수 있는 한마디를 같이 만들어 볼까요?",
  ],
  [
    "우리 둘만의 기념일 전통을 하나 만든다면요?",
    "해마다 같은 곳에서 같은 포즈로 사진 찍기",
    "해마다 번갈아 처음 해 보는 데이트 준비하기",
    "십 년 뒤에 돌아보면 어느 쪽에서 우리다운 모습이 더 잘 보일까요?",
  ],
  [
    "연인에게 한 가지 능력을 선물할 수 있다면요?",
    "좋았던 순간의 기분을 다시 느끼는 능력",
    "힘들 때 내 응원 한마디를 바로 듣는 능력",
    "상대에게 주고 싶은 것과 직접 받고 싶은 것이 같나요? 언제 그 능력을 쓰고 싶어요?",
  ],
  [
    "내일 아침 둘이 쓸 수 있는 시간이 딱 삼십 분이에요.",
    "이불 속에서 천천히 어젯밤 이야기 나누기",
    "손잡고 나가 동네 빵집에서 아침 골라 오기",
    "내일 실제로 해 본다면 상대를 위해 보태고 싶은 작은 행동이 있을까요?",
  ],
] as const;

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
  const [situation, a, b, followUp] = topics[deck[0]];
  const options = [a, b];
  function next() {
    setDeck(deck.length > 1 ? deck.slice(1) : shuffledTopics(deck[0]));
    setAnswers([]);
    setPassed(false);
  }
  return (
    <>
      <Card peach>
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
          <Card green>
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
              <Card peach>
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
