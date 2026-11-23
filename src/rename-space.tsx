import React, { useState } from "react";
import { useRoom } from "./data";
import { Button, Entry, Hint, Sheet, useSubmit } from "./ui";

function RenameSheet({
  title,
  initial,
  limit,
  hint,
  path,
  field,
  close,
}: {
  title: string;
  initial: string;
  limit: number;
  hint: string;
  path: string;
  field: string;
  close: () => void;
}) {
  const { write } = useRoom();
  const [name, setName] = useState(initial);
  const { busy, run } = useSubmit();
  return (
    <Sheet title={title} onClose={close}>
      <Entry
        accessibilityLabel={title}
        maxLength={limit}
        value={name}
        onChangeText={setName}
      />
      <Hint>{hint}</Hint>
      <Button
        title="이름 저장"
        disabled={busy || !name.trim()}
        onPress={() =>
          void run(async () => {
            await write(path, { [field]: name }, "PUT");
            close();
          })
        }
      />
    </Sheet>
  );
}

export function RenameSpace({ close }: { close: () => void }) {
  const { data } = useRoom();
  return (
    <RenameSheet
      title="둘이 부를 앱 이름"
      initial={data?.title ?? ""}
      limit={30}
      hint="두 사람의 홈에 함께 표시돼요."
      path="/room/title"
      field="title"
      close={close}
    />
  );
}

export function RenameMe({ close }: { close: () => void }) {
  const { data } = useRoom();
  return (
    <RenameSheet
      title="내 이름"
      initial={data?.members.find((m) => m.id === data.me)?.name ?? ""}
      limit={24}
      hint="상대의 화면과 알림에 이 이름으로 보여요."
      path="/me/name"
      field="name"
      close={close}
    />
  );
}
