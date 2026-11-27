import React, { useState } from "react";
import { useRoom } from "./data";
import { Text } from "./typography";
import { DateField } from "./date-field";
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

const types = ["A", "B", "O", "AB"];

// Stored as ABO plus "-" for Rh negative: "AB-" reads "Rh- AB형".
const bloodName = (blood: string) =>
  blood.endsWith("-") ? `Rh- ${blood.slice(0, -1)}형` : blood + "형";

// "1999-06-09", "AB" -> "6월 9일, AB형"; empty parts drop out.
export function profileLine(m: { birthday?: string; blood?: string }) {
  // Older servers and cached state have no profile fields yet.
  const birthday = m.birthday ?? "",
    blood = m.blood ?? "";
  const [, month, day] = birthday.split("-").map(Number);
  return (
    [birthday && `${month}월 ${day}일`, blood && bloodName(blood)]
      .filter(Boolean)
      .join(", ") || "아직 안 넣었어요"
  );
}

export function EditProfile({ close }: { close: () => void }) {
  const { data, write } = useRoom();
  const me = data?.members.find((m) => m.id === data.me);
  const [birthday, setBirthday] = useState(me?.birthday ?? "");
  const [type, setType] = useState((me?.blood ?? "").replace("-", ""));
  const [negative, setNegative] = useState(!!me?.blood?.endsWith("-"));
  const { busy, run } = useSubmit();
  const blood = type && type + (negative ? "-" : "");
  return (
    <Sheet title="내 생일과 혈액형" onClose={close}>
      <DateField
        label="생일"
        value={birthday}
        onChange={setBirthday}
        max={data?.today}
        wheel
        start="2000-01-01"
        placeholder="생일 고르기"
      />
      <Hint>생일은 기념일에 매년 뜨고, 일주일 전에 상대에게 알려 줘요.</Hint>
      <Text style={styles.bold}>혈액형</Text>
      <View style={[styles.row, { gap: 8 }]}>
        {types.map((b) => (
          <View key={b} style={{ flex: 1 }}>
            <Button
              secondary={type !== b}
              title={b + "형"}
              onPress={() => setType(type === b ? "" : b)}
            />
          </View>
        ))}
      </View>
      {!!type && (
        <View style={[styles.row, { gap: 8 }]}>
          <View style={{ flex: 1 }}>
            <Button
              secondary={negative}
              title="Rh+ (대부분)"
              onPress={() => setNegative(false)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              secondary={!negative}
              title="Rh-"
              onPress={() => setNegative(true)}
            />
          </View>
        </View>
      )}
      <Button
        title="저장"
        disabled={busy}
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
