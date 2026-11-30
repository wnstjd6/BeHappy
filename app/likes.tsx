import React, { useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { Text } from "../src/typography";
import { PrivacySettings } from "../src/privacy-settings";
import { deviceKey } from "../src/private-content";
import { request as api, keyForWrite, useRoom, type Space } from "../src/data";
import {
  Button,
  Card,
  Entry,
  Hint,
  Screen,
  Sheet,
  color,
  radius,
  styles,
  useSubmit,
} from "../src/ui";

type Like = Space["likes"][number];
type Kind = "food" | "gift" | "place" | "taste" | "dislike";
const kinds: { key: Kind; label: string; icon: SymbolViewProps["name"] }[] = [
  {
    key: "food",
    label: "먹는 것",
    icon: { ios: "fork.knife", android: "restaurant" },
  },
  {
    key: "gift",
    label: "갖고 싶은 것",
    icon: { ios: "gift", android: "redeem" },
  },
  {
    key: "place",
    label: "가고 싶은 곳",
    icon: { ios: "mappin.and.ellipse", android: "place" },
  },
  { key: "taste", label: "취향", icon: { ios: "heart", android: "favorite" } },
  {
    key: "dislike",
    label: "싫어하는 것",
    icon: { ios: "hand.thumbsdown", android: "thumb_down" },
  },
];

function Chip({
  label,
  on,
  onPress,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[ui.chip, on && ui.chipOn]}
    >
      <Text style={[styles.bold, on && { color: color.paper }]}>{label}</Text>
    </Pressable>
  );
}

function KindPicker({
  value,
  onChange,
}: {
  value: Kind;
  onChange: (kind: Kind) => void;
}) {
  return (
    <View style={ui.chips}>
      {kinds.map((k) => (
        <Chip
          key={k.key}
          label={k.label}
          on={value === k.key}
          onPress={() => onChange(k.key)}
        />
      ))}
    </View>
  );
}

function EditLike({ like, close }: { like: Like; close: () => void }) {
  const { write } = useRoom();
  const [text, setText] = useState(like.text);
  const [kind, setKind] = useState(like.kind as Kind);
  const [done, setDone] = useState(!!like.done);
  const { busy, run } = useSubmit();
  const save = (next = done) =>
    run(async () => {
      await write("/likes/" + like.id, { text, kind, done: next }, "PUT");
      close();
    });
  return (
    <Sheet title="메모 고치기" onClose={() => !busy && close()}>
      <Entry
        accessibilityLabel="메모"
        maxLength={200}
        multiline
        value={text}
        onChangeText={setText}
      />
      <KindPicker value={kind} onChange={setKind} />
      <Button
        secondary={!done}
        title={done ? "챙겨 줬어요" : "챙겨 줬으면 눌러 주세요"}
        onPress={() => setDone(!done)}
      />
      <Button
        title="저장"
        disabled={busy || !text.trim()}
        onPress={() => void save()}
      />
      {/* Kept apart from 저장 so a slip doesn't delete. */}
      <View style={{ marginTop: 24 }}>
        <Button
          secondary
          title="이 메모 지우기"
          disabled={busy}
          onPress={() =>
            Alert.alert("이 메모를 지울까요?", like.text, [
              { text: "취소", style: "cancel" },
              {
                text: "지우기",
                style: "destructive",
                onPress: () =>
                  void run(async () => {
                    await write("/likes/" + like.id, {}, "DELETE");
                    close();
                  }),
              },
            ])
          }
        />
      </View>
    </Sheet>
  );
}

export default function Likes() {
  const { data, token, refresh, write } = useRoom();
  const [manageKey, setManageKey] = useState(
    () => !data?.privacy?.noteFingerprint,
  );
  const [retry, setRetry] = useState(0);
  const [migrationError, setMigrationError] = useState(false);
  const [filter, setFilter] = useState<Kind | null>(null);
  const [text, setText] = useState("");
  const [kind, setKind] = useState<Kind>("food");
  const [request, setRequest] = useState(keyForWrite);
  const [editing, setEditing] = useState<Like | null>(null);
  const { busy, run } = useSubmit();
  const connected =
    !!data?.privacy?.noteFingerprint && !!deviceKey(token, true);
  const nextNote = connected ? data?.likes.find((note) => !note.sealed) : null;
  useEffect(() => {
    if (!nextNote) return;
    let active = true;
    setMigrationError(false);
    void api("/likes/" + nextNote.id + "/seal", token, "PUT", {
      text: nextNote.text,
      revision: nextNote.revision,
    })
      .then(async () => {
        if (active) await refresh(true);
      })
      .catch(() => {
        if (active) setMigrationError(true);
      });
    return () => {
      active = false;
    };
  }, [token, nextNote?.id, nextNote?.text, nextNote?.revision, retry, refresh]);
  if (!data) return null;
  if (data.privacy?.noteFingerprint === undefined)
    return (
      <Screen>
        <Hint>서버 업데이트 후에 취향 메모를 열어 주세요.</Hint>
      </Screen>
    );
  if (!connected)
    return (
      <Screen>
        <PrivacySettings personal />
      </Screen>
    );
  const partner = data.members.find((m) => m.id !== data.me)?.name ?? "상대";
  const count = (k: Kind) => data.likes.filter((l) => l.kind === k).length;
  const shown = kinds.filter(
    (k) => (filter ? k.key === filter : true) && count(k.key),
  );
  return (
    <Screen>
      <View style={{ gap: 8 }}>
        <Entry
          label={`${partner}님에 대해 기억할 것`}
          placeholder="예: 딸기 생크림 케이크"
          maxLength={200}
          value={text}
          onChangeText={setText}
        />
        {!!text.trim() && (
          <>
            <KindPicker value={kind} onChange={setKind} />
            <Button
              title="적어 두기"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await write("/likes", { text, kind, request });
                  setText("");
                  setRequest(keyForWrite());
                  setFilter(null);
                })
              }
            />
          </>
        )}
        <Hint>나만 볼 수 있어요. 선물 고를 때 꺼내 보세요.</Hint>
      </View>
      {migrationError && (
        <Button
          secondary
          title="이전 메모 암호화 다시 시도하기"
          onPress={() => setRetry((n) => n + 1)}
        />
      )}
      {data.likes.length > 0 && (
        <View style={ui.chips}>
          <Chip
            label={`전체 ${data.likes.length}`}
            on={!filter}
            onPress={() => setFilter(null)}
          />
          {kinds
            .filter((k) => count(k.key))
            .map((k) => (
              <Chip
                key={k.key}
                label={`${k.label} ${count(k.key)}`}
                on={filter === k.key}
                onPress={() => setFilter(filter === k.key ? null : k.key)}
              />
            ))}
        </View>
      )}
      {!data.likes.length && (
        <Hint>
          아직 적은 게 없어요. 대화하다 들은 좋아하는 음식, 갖고 싶다던 것,
          알레르기 같은 걸 적어 보세요.
        </Hint>
      )}
      {shown.map((k) => (
        <Card key={k.key}>
          <View style={[styles.row, { gap: 8, justifyContent: "flex-start" }]}>
            <SymbolView name={k.icon} size={18} tintColor={color.green} />
            <Text style={styles.bold}>{k.label}</Text>
          </View>
          <View>
            {data.likes
              .filter((l) => l.kind === k.key)
              .map((like, i) => (
                <Pressable
                  key={like.id}
                  accessibilityRole="button"
                  accessibilityLabel={
                    like.unreadable
                      ? "이 메모를 열 수 없어요"
                      : like.text +
                        (like.done ? ", 챙겨 줬어요" : "") +
                        ", 고치기"
                  }
                  disabled={like.unreadable}
                  accessibilityState={{ disabled: like.unreadable }}
                  onPress={() => setEditing(like)}
                  style={[ui.row, i > 0 && ui.rule]}
                >
                  <Text
                    style={[styles.text, { flex: 1 }, !!like.done && ui.done]}
                  >
                    {like.unreadable ? "이 메모를 열 수 없어요." : like.text}
                  </Text>
                  {!!like.done && (
                    <SymbolView
                      name={{ ios: "checkmark", android: "check" }}
                      size={16}
                      tintColor={color.muted}
                    />
                  )}
                </Pressable>
              ))}
          </View>
        </Card>
      ))}
      <Button
        secondary
        title={manageKey ? "열쇠 관리 닫기" : "내 메모 열쇠 보관·복구"}
        onPress={() => setManageKey(!manageKey)}
      />
      {manageKey && <PrivacySettings personal />}
      {editing && <EditLike like={editing} close={() => setEditing(null)} />}
    </Screen>
  );
}

const ui = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  chipOn: { backgroundColor: color.green, borderColor: color.green },
  row: {
    minHeight: 48,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  rule: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.line,
  },
  done: { color: color.muted, textDecorationLine: "line-through" },
});
