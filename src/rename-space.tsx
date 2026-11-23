import React, { useState } from "react";
import { useRoom } from "./data";
import { Button, Entry, Hint, Sheet, useSubmit } from "./ui";

export function RenameSpace({ close }: { close: () => void }) {
  const { data, write } = useRoom();
  const [name, setName] = useState(data?.title ?? "");
  const { busy, run } = useSubmit();
  return (
    <Sheet title="둘이 부를 앱 이름" onClose={close}>
      <Entry
        accessibilityLabel="우리 공간 이름"
        maxLength={30}
        value={name}
        onChangeText={setName}
      />
      <Hint>두 사람의 홈에 함께 표시돼요.</Hint>
      <Button
        title="이름 저장"
        disabled={busy || !name.trim()}
        onPress={() =>
          void run(async () => {
            await write("/room/title", { title: name }, "PUT");
            close();
          })
        }
      />
    </Sheet>
  );
}
