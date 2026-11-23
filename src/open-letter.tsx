import React from "react";
import { memberName, useRoom, type Letter } from "./data";
import { Card, Hint, P, Pic, Sheet } from "./ui";
export function OpenLetter({
  letter,
  close,
}: {
  letter: Letter;
  close: () => void;
}) {
  const { data } = useRoom();
  const current = data!.letters.find((l) => l.id === letter.id) ?? letter;
  const p = data!.photos.find((v) => v.id === current.photo);
  return (
    <Sheet title="우리의 편지" onClose={close}>
      <Hint>
        {memberName(data!, current.author)}가 쓴 편지 · {current.opensOn}
      </Hint>
      {p && <Pic photo={p} style={{ aspectRatio: 1.6 }} />}
      <Card green>
        <P>{current.body ?? current.opensOn + "에 봉투가 열려요."}</P>
      </Card>
    </Sheet>
  );
}
