import { RoomPhoto } from "./room-photo";
import React from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { Text } from "./typography";
import * as Picker from "expo-image-picker";
import { keyForWrite, useRoom } from "./data";
import { Button, color, radius, styles, useSubmit } from "./ui";

export function AttachedPhoto({ id, label }: { id: string; label: string }) {
  const { token } = useRoom();
  return (
    <RoomPhoto
      id={id}
      token={token}
      accessibilityLabel={label}
      resizeMode="cover"
      style={attach.photo}
    />
  );
}

// shortcut: the photo uploads as soon as it is picked, so a sheet closed without saving leaves an unused photo row; clean up if storage grows.
export function AttachPhoto({
  kind,
  value,
  onChange,
}: {
  kind: "food" | "review" | "letter";
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const { write } = useRoom(),
    { busy, run } = useSubmit();
  async function choose() {
    const result = await Picker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      base64: true,
      quality: 0.65,
    });
    const image = result.canceled ? null : result.assets[0]?.base64;
    if (!image) return;
    if (image.length > Math.ceil((8 * 1024 * 1024) / 3) * 4) {
      Alert.alert("사진이 너무 커요.", "8MB까지 넣을 수 있어요.");
      return;
    }
    const { id } = await write("/photos", {
      image,
      kind,
      request: keyForWrite(),
    });
    onChange(id);
  }
  if (value)
    return (
      <View style={attach.row}>
        <AttachedPhoto id={value} label="넣은 사진" />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="넣은 사진 빼기"
          onPress={() => onChange(null)}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text style={[styles.bold, { color: color.muted }]}>사진 빼기</Text>
        </Pressable>
      </View>
    );
  return (
    <Button
      secondary
      title={busy ? "사진 올리는 중…" : "사진 넣기"}
      disabled={busy}
      onPress={() => void run(choose)}
    />
  );
}

const attach = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  photo: {
    width: 88,
    height: 88,
    borderRadius: radius.photo,
    backgroundColor: color.faint,
  },
});
