import React, { useState } from "react";
import { useRoom } from "./data";
import { DateField } from "./date-field";
import { Button, Hint, Sheet, useSubmit } from "./ui";

export function EditSince({ close }: { close: () => void }) {
  const { data, write } = useRoom();
  const [since, setSince] = useState(data?.since ?? "");
  const { busy, run } = useSubmit();
  return (
    <Sheet title="처음 만난 날" onClose={() => !busy && close()}>
      <DateField
        label="처음 만난 날"
        value={since}
        onChange={setSince}
        max={data?.today}
        wheel
      />
      <Hint>
        바꾸면 만난 날짜와 100일, 주년 기념일이 두 사람 모두에게 새로 계산돼요.
      </Hint>
      <Button
        title="날짜 저장"
        disabled={busy || !/^\d{4}-\d{2}-\d{2}$/.test(since)}
        onPress={() =>
          void run(async () => {
            await write("/room/since", { since }, "PUT");
            close();
          })
        }
      />
    </Sheet>
  );
}
