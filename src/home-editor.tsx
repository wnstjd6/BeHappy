import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./typography";
import { SymbolView } from "expo-symbols";
import {
  Button,
  Card,
  H,
  Hint,
  Sheet,
  color,
  styles,
  useSubmit,
  radius,
} from "./ui";
import { SpaceIcon } from "./space-icon";
import {
  blockIds,
  blockLabels,
  themeIds,
  themes,
  type HomeBlock,
  type HomeLayout,
} from "./home-settings";

const controls = {
  up: { ios: "chevron.up", android: "keyboard_arrow_up" },
  down: { ios: "chevron.down", android: "keyboard_arrow_down" },
  remove: { ios: "minus.circle", android: "remove_circle_outline" },
} as const;

function Control({
  action,
  label,
  disabled,
  onPress,
}: {
  action: keyof typeof controls;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[editor.control, { opacity: disabled ? 0.25 : 1 }]}
    >
      <SymbolView name={controls[action]} size={20} tintColor={color.green} />
    </Pressable>
  );
}

export function HomeEditor({
  current,
  title,
  onClose,
  onSave,
}: {
  current: HomeLayout;
  title: string;
  onClose: () => void;
  onSave: (home: HomeLayout) => Promise<void>;
}) {
  const [draft, setDraft] = useState(current);
  const { busy, run } = useSubmit();
  const theme = themes[draft.theme];
  const changedElsewhere = draft.revision !== current.revision;
  const available = blockIds.filter((id) => !draft.blocks.includes(id));
  function move(block: HomeBlock, offset: number) {
    setDraft((old) => {
      const blocks = old.blocks.slice();
      const from = blocks.indexOf(block);
      const to = from + offset;
      if (from < 0 || to < 0 || to >= blocks.length) return old;
      [blocks[from], blocks[to]] = [blocks[to], blocks[from]];
      return { ...old, blocks };
    });
  }
  return (
    <Sheet
      title="우리 홈 꾸미기"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <View style={[editor.cover, { backgroundColor: theme.cover }]}>
        <View style={{ flex: 1, gap: 5 }}>
          <Hint>우리 홈 표지</Hint>
          <Text style={[styles.heading, { color: theme.ink }]}>{title}</Text>
        </View>
        <SpaceIcon size={62} />
      </View>
      <View style={editor.swatches}>
        {themeIds.map((id) => (
          <Pressable
            key={id}
            disabled={busy}
            accessibilityRole="button"
            accessibilityState={{ selected: draft.theme === id }}
            accessibilityLabel={themes[id].name + " 표지"}
            onPress={() => setDraft({ ...draft, theme: id })}
            style={[
              editor.swatch,
              {
                backgroundColor: themes[id].cover,
                borderColor:
                  draft.theme === id ? themes[id].ink : "transparent",
              },
            ]}
          >
            <Text style={{ color: themes[id].ink, fontWeight: "600" }}>
              {themes[id].name}
            </Text>
          </Pressable>
        ))}
      </View>
      {changedElsewhere && (
        <Card>
          <Hint>
            상대가 홈을 바꿨어요. 최신 구성을 불러와 이어서 꾸며 주세요.
          </Hint>
          <Button
            secondary
            title="최신 홈 불러오기"
            onPress={() => setDraft(current)}
          />
        </Card>
      )}
      <Card>
        <H>홈에 담은 블록</H>
        <Hint>위에서부터 홈에 보여요. 뺀 블록의 기록은 그대로 보관돼요.</Hint>
        {draft.blocks.map((id, index) => (
          <View key={id} style={editor.row}>
            <Text style={[styles.bold, { flex: 1 }]}>{blockLabels[id]}</Text>
            <Control
              action="up"
              label={blockLabels[id] + " 위로"}
              disabled={busy || index === 0}
              onPress={() => move(id, -1)}
            />
            <Control
              action="down"
              label={blockLabels[id] + " 아래로"}
              disabled={busy || index === draft.blocks.length - 1}
              onPress={() => move(id, 1)}
            />
            <Control
              action="remove"
              label={blockLabels[id] + " 홈에서 빼기"}
              disabled={busy}
              onPress={() =>
                setDraft({
                  ...draft,
                  blocks: draft.blocks.filter((x) => x !== id),
                })
              }
            />
          </View>
        ))}
      </Card>
      {available.length > 0 && (
        <Card>
          <H>더 담을 블록</H>
          <View style={editor.choices}>
            {available.map((id) => (
              <Pressable
                key={id}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={blockLabels[id] + " 담기"}
                onPress={() =>
                  setDraft({ ...draft, blocks: [...draft.blocks, id] })
                }
                style={editor.add}
              >
                <Text style={{ color: color.green, fontWeight: "600" }}>
                  ＋ {blockLabels[id]}
                </Text>
              </Pressable>
            ))}
          </View>
        </Card>
      )}
      <Button
        title={busy ? "적용하는 중…" : "이 구성으로 적용"}
        disabled={busy || changedElsewhere}
        onPress={() =>
          void run(async () => {
            await onSave(draft);
            onClose();
          })
        }
      />
    </Sheet>
  );
}
const editor = StyleSheet.create({
  cover: {
    flexDirection: "row",
    alignItems: "center",
    padding: 19,
    gap: 12,
    borderRadius: radius.card,
  },
  swatches: { flexDirection: "row", gap: 8 },
  swatch: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
    padding: 6,
    borderWidth: 2,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  control: {
    width: 44,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  add: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: "center",
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
});
