import React, { useState } from "react";
import { Text, View } from "react-native";
import { memberName, useRoom, type Question } from "./data";
import {
  Button,
  Card,
  Entry,
  H,
  Hint,
  P,
  Sheet,
  styles,
  useSubmit,
} from "./ui";

export function QuestionCard({ question }: { question: Question }) {
  const { data, write } = useRoom(),
    [open, setOpen] = useState(false),
    [draft, setDraft] = useState(""),
    { busy, run } = useSubmit();
  const own = question.answers.find((x) => x.author === data!.me);
  const current = data!.today === question.day;
  return (
    <Card>
      <Hint>
        {current ? "오늘의 질문" : "그날의 질문"} · {question.day}
      </Hint>
      <H>{question.prompt}</H>
      <Hint>
        {question.unlocked
          ? "서로의 답변이 열렸어요."
          : own
            ? "내 답을 남겼어요. 두 사람 모두 답하면 함께 열려요."
            : "두 사람이 각각 답을 남기면 서로의 답을 볼 수 있어요."}
      </Hint>
      {current && data!.streak > 0 && (
        <Text style={styles.bold}>
          함께 답한 지 {data!.streak}일째 이어지고 있어요
        </Text>
      )}
      <Button
        secondary
        title={
          question.unlocked
            ? "서로의 답 읽기"
            : own
              ? "내 답 보기"
              : "내 답 남기기"
        }
        onPress={() => {
          setDraft(own?.body || "");
          setOpen(true);
        }}
      />
      {open && (
        <Sheet
          title="우리의 하루 질문"
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <Hint>{question.day}</Hint>
          <H>{question.prompt}</H>
          {question.answers.map((a) => (
            <View key={a.author} style={{ gap: 6 }}>
              <Text style={styles.bold}>{memberName(data!, a.author)}</Text>
              <P>{a.body}</P>
            </View>
          ))}
          {!question.unlocked && (
            <Hint>두 답변이 모두 모이면 상대의 답변도 열립니다.</Hint>
          )}
          {(current || !own) && (
            <>
              <Entry
                accessibilityLabel="이 질문에 대한 내 답"
                multiline
                placeholder="나의 이야기를 적어 보세요."
                value={draft}
                onChangeText={setDraft}
                maxLength={1200}
              />
              <Button
                disabled={busy || !draft.trim()}
                title={own ? "내 답 수정하기" : "내 답 저장하기"}
                onPress={() =>
                  void run(async () => {
                    await write(
                      "/answers",
                      { day: question.day, answer: draft },
                      "PUT",
                    );
                    setOpen(false);
                  })
                }
              />
            </>
          )}
        </Sheet>
      )}
    </Card>
  );
}
