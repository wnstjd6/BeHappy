import React, { useState } from "react";
import { Alert, View } from "react-native";
import { Text } from "../src/typography";
import { keyForWrite, useRoom, type Space } from "../src/data";
import {
  Button,
  Card,
  Entry,
  Hint,
  Screen,
  Sheet,
  styles,
  useSubmit,
} from "../src/ui";

type Like = Space["likes"][number];

function EditLike({ like, close }: { like: Like; close: () => void }) {
  const { write } = useRoom();
  const [text, setText] = useState(like.text);
  const { busy, run } = useSubmit();
  return (
    <Sheet title="메모 고치기" onClose={() => !busy && close()}>
      <Entry
        accessibilityLabel="좋아하는 것"
        maxLength={200}
        multiline
        value={text}
        onChangeText={setText}
      />
      <Button
        title="저장"
        disabled={busy || !text.trim()}
        onPress={() =>
          void run(async () => {
            await write("/likes/" + like.id, { text }, "PUT");
            close();
          })
        }
      />
    </Sheet>
  );
}

export default function Likes() {
  const { data, write } = useRoom();
  const [text, setText] = useState("");
  const [request, setRequest] = useState(keyForWrite);
  const [editing, setEditing] = useState<Like | null>(null);
  const { busy, run } = useSubmit();
  if (!data) return null;
  const partner = data.members.find((m) => m.id !== data.me)?.name ?? "상대";
  function remove(like: Like) {
    Alert.alert("이 메모를 지울까요?", like.text, [
      { text: "취소", style: "cancel" },
      {
        text: "지우기",
        style: "destructive",
        onPress: () => void run(() => write("/likes/" + like.id, {}, "DELETE")),
      },
    ]);
  }
  return (
    <Screen>
      <Card>
        <Entry
          label={`${partner}님이 좋아하는 것`}
          placeholder="예: 딸기 생크림 케이크, 향은 우디 계열"
          maxLength={200}
          value={text}
          onChangeText={setText}
        />
        <Hint>나만 볼 수 있어요. 선물 고를 때 꺼내 보세요.</Hint>
        <Button
          title="적어 두기"
          disabled={busy || !text.trim()}
          onPress={() =>
            void run(async () => {
              await write("/likes", { text, request });
              setText("");
              setRequest(keyForWrite());
            })
          }
        />
      </Card>
      {!data.likes.length && (
        <Hint>
          아직 적은 게 없어요. 대화하다 들은 좋아하는 음식, 브랜드, 꽃을 적어
          보세요.
        </Hint>
      )}
      {data.likes.map((like) => (
        <Card key={like.id}>
          <Text style={styles.text}>{like.text}</Text>
          <Hint>{like.createdAt.slice(0, 10)}</Hint>
          <View style={[styles.row, { gap: 8 }]}>
            <View style={{ flex: 1 }}>
              <Button
                secondary
                title="고치기"
                onPress={() => setEditing(like)}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                secondary
                title="지우기"
                disabled={busy}
                onPress={() => remove(like)}
              />
            </View>
          </View>
        </Card>
      ))}
      {editing && <EditLike like={editing} close={() => setEditing(null)} />}
    </Screen>
  );
}
