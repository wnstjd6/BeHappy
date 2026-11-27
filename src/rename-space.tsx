import React, { useState } from "react";
import { useRoom } from "./data";
import { View } from "react-native";
import { Button, Entry, Hint, Sheet, styles, useSubmit } from "./ui";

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

const bloods = ["A", "B", "O", "AB"];

// "1999-06-09", "AB" -> "6월 9일, AB형"; empty parts drop out.
export function profileLine(m: { birthday?: string; blood?: string }) {
  // Older servers and cached state have no profile fields yet.
  const birthday = m.birthday ?? "",
    blood = m.blood ?? "";
  const [, month, day] = birthday.split("-").map(Number);
  return (
    [birthday && `${month}월 ${day}일`, blood && blood + "형"]
      .filter(Boolean)
      .join(", ") || "아직 안 넣었어요"
  );
}

export function EditProfile({ close }: { close: () => void }) {
  const { data, write } = useRoom();
  const me = data?.members.find((m) => m.id === data.me);
  const [birthday, setBirthday] = useState(me?.birthday ?? "");
  const [blood, setBlood] = useState(me?.blood ?? "");
  const { busy, run } = useSubmit();
  return (
    <Sheet title="내 생일과 혈액형" onClose={close}>
      <Entry
        label="생일"
        accessibilityLabel="생일"
        placeholder="1999-06-09"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
        value={birthday}
        onChangeText={setBirthday}
      />
      <Hint>생일은 기념일에 매년 뜨고, 일주일 전에 상대에게 알려 줘요.</Hint>
      <View style={[styles.row, { gap: 8 }]}>
        {bloods.map((b) => (
          <View key={b} style={{ flex: 1 }}>
            <Button
              secondary={blood !== b}
              title={b + "형"}
              onPress={() => setBlood(blood === b ? "" : b)}
            />
          </View>
        ))}
      </View>
      <Button
        title="저장"
        disabled={
          busy || !(birthday === "" || /^\d{4}-\d{2}-\d{2}$/.test(birthday))
        }
        onPress={() =>
          void run(async () => {
            await write("/me/profile", { birthday, blood }, "PUT");
            close();
          })
        }
      />
    </Sheet>
  );
}
