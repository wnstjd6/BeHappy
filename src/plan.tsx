import React, { useState } from "react";
import { Text } from "react-native";
import { keyForWrite, useRoom } from "./data";
import { Button, Card, H, Hint, styles, useSubmit } from "./ui";
import courses from "./courses.json";

export type Course = (typeof courses)[number];

export function randomCourse() {
  return courses[Math.floor(Math.random() * courses.length)];
}

export function useSendPlan() {
  const { write } = useRoom();
  return (course: Course) =>
    write("/plans", { ...course, request: keyForWrite() });
}

// Today's plan between the two: an answer for the partner, a wait for the sender.
export function PlanStatus() {
  const { data, write } = useRoom();
  const { busy, run } = useSubmit();
  if (!data) return null;
  const partner = data.members.find((m) => m.id !== data.me)?.name ?? "상대";
  const plan = data.plans.find(
    (p) => p.status === "pending" || p.status === "accepted",
  );
  if (!plan) return null;
  const steps = (
    <>
      {!!plan.area && <Hint>{plan.area}</Hint>}
      <Text style={styles.bold}>1　{plan.first}</Text>
      {!!plan.second && <Text style={styles.bold}>2　{plan.second}</Text>}
    </>
  );
  if (plan.status === "accepted")
    return (
      <Card>
        <H>오늘 만나요</H>
        {steps}
        <Hint>데이트 기록에 담아 뒀어요.</Hint>
      </Card>
    );
  if (plan.author === data.me)
    return (
      <Card>
        <H>{partner}님 답을 기다리는 중</H>
        {steps}
      </Card>
    );
  const answer = (accept: boolean) =>
    void run(() => write("/plans/" + plan.id, { accept }, "PUT"));
  return (
    <Card>
      <H>{partner}님이 오늘 보자고 해요</H>
      {steps}
      <Button title="좋아" disabled={busy} onPress={() => answer(true)} />
      <Button
        secondary
        title="다음에"
        disabled={busy}
        onPress={() => answer(false)}
      />
    </Card>
  );
}

export function PlanCard() {
  const { data } = useRoom();
  const send = useSendPlan();
  const { busy, run } = useSubmit();
  const [course, setCourse] = useState(randomCourse);
  if (!data) return null;
  if (data.plans.some((p) => p.status === "pending" || p.status === "accepted"))
    return <PlanStatus />;
  return (
    <Card>
      <H>오늘 볼래?</H>
      <Hint>{course.area}</Hint>
      <Text style={styles.bold}>1　{course.first}</Text>
      <Text style={styles.bold}>2　{course.second}</Text>
      <Button
        title="이 코스로 보내기"
        disabled={busy}
        onPress={() => void run(async () => void (await send(course)))}
      />
      <Button
        secondary
        title="다른 코스"
        onPress={() => setCourse(randomCourse())}
      />
    </Card>
  );
}
