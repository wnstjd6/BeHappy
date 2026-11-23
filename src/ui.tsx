import React, { useRef, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { memberName, photoSource, useRoom, type Photo } from "./data";
export const color = {
  green: "#476443",
  mint: "#E6F0D7",
  faint: "#EFF3E7",
  canvas: "#FCFBF5",
  peach: "#FBE9DF",
  ink: "#2D382C",
  muted: "#5C6856",
  line: "#DDE3D3",
  paper: "#FFFFFF",
};
export function Title({ children }: { children: React.ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.title}>
      {children}
    </Text>
  );
}
export function H({ children }: { children: React.ReactNode }) {
  return (
    <Text accessibilityRole="header" style={styles.heading}>
      {children}
    </Text>
  );
}
export function P({ children }: { children: React.ReactNode }) {
  return <Text style={styles.text}>{children}</Text>;
}
export function Hint({ children }: { children: React.ReactNode }) {
  return <Text style={styles.hint}>{children}</Text>;
}
export function Card({
  children,
  green = false,
  peach = false,
}: {
  children: React.ReactNode;
  green?: boolean;
  peach?: boolean;
}) {
  return (
    <View
      style={[
        styles.card,
        green && { backgroundColor: color.mint },
        peach && { backgroundColor: color.peach },
      ]}
    >
      {children}
    </View>
  );
}
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: secondary ? color.faint : color.green,
          opacity: disabled ? 0.5 : pressed ? 0.76 : 1,
        },
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          { color: secondary ? color.green : "white" },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Entry(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor="#69756C"
      {...props}
      style={[
        styles.input,
        props.multiline && { minHeight: 110, textAlignVertical: "top" },
        props.style,
      ]}
    />
  );
}
export function Screen({ children }: { children: React.ReactNode }) {
  const { error } = useRoom();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: color.canvas }}
      contentContainerStyle={styles.page}
    >
      {!!error && <Hint>{error}</Hint>}
      {children}
    </ScrollView>
  );
}
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: color.canvas }}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.sheetHeader}>
            <H>{title}</H>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8}>
              <Text style={{ color: color.green, fontSize: 17, padding: 10 }}>
                닫기
              </Text>
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.sheetBody}
          >
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
export function Pic({ photo, style }: { photo: Photo; style?: ViewStyle }) {
  const { token } = useRoom();
  return (
    <View
      style={[
        {
          borderRadius: 16,
          overflow: "hidden",
          backgroundColor: color.faint,
          aspectRatio: 1,
        },
        style,
      ]}
    >
      <Image
        source={photoSource(photo.id, token)}
        accessibilityLabel={photo.caption || "공유한 사진"}
        resizeMode="cover"
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}
export function Gallery({
  photos,
  open,
}: {
  photos: Photo[];
  open: (p: Photo) => void;
}) {
  const { data } = useRoom();
  return (
    <View style={styles.grid}>
      {photos.map((pic) => (
        <Pressable
          key={pic.id}
          accessibilityRole="button"
          accessibilityLabel={
            (data ? memberName(data, pic.author) : "") +
            "의 사진 " +
            pic.caption
          }
          onPress={() => open(pic)}
          style={{ width: "48%", gap: 6 }}
        >
          <Pic photo={pic} />
          <Text style={styles.bold}>
            {data ? memberName(data, pic.author) : ""}
          </Text>
          {!!pic.caption && (
            <Text numberOfLines={2} style={styles.hint}>
              {pic.caption}
            </Text>
          )}
        </Pressable>
      ))}
    </View>
  );
}
export function useSubmit() {
  const [busy, setBusy] = useState(false),
    lock = useRef(false);
  return {
    busy,
    run: async (fn: () => Promise<void>) => {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      try {
        await fn();
      } catch (e) {
        Alert.alert(
          "확인해 주세요",
          e instanceof Error ? e.message : "다시 시도해 주세요.",
        );
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
  };
}
export function Invite() {
  const { data } = useRoom();
  if (!data?.invite) return null;
  return (
    <Card>
      <H>둘만의 공간에 초대하기</H>
      <Text
        selectable
        style={{
          fontSize: 22,
          fontWeight: "700",
          letterSpacing: 2,
          color: color.green,
        }}
      >
        {data.invite}
      </Text>
      <Button
        secondary
        title="초대 코드 공유"
        onPress={() => {
          void Share.share({
            message:
              data.title +
              "에 초대할게. BeHappy에서 이 코드를 입력해 줘. " +
              data.invite,
          }).catch(() => Alert.alert("공유 창을 열 수 없어요."));
        }}
      />
    </Card>
  );
}
export const styles = StyleSheet.create({
  page: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 44, gap: 18 },
  title: {
    fontSize: 34,
    lineHeight: 44,
    color: color.ink,
    fontWeight: "700",
    fontFamily: Platform.select({
      ios: "ui-rounded",
      android: "sans-serif-rounded",
    }),
    letterSpacing: -1.2,
  },
  heading: {
    fontSize: 21,
    lineHeight: 29,
    color: color.ink,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  text: { fontSize: 17, lineHeight: 25, color: color.ink },
  hint: { fontSize: 14, lineHeight: 21, color: color.muted },
  bold: { fontSize: 16, color: color.ink, fontWeight: "600" },
  card: {
    backgroundColor: color.paper,
    borderRadius: 28,
    borderCurve: "continuous",
    boxShadow: "0 3px 12px rgba(67, 77, 44, 0.06)",
    padding: 20,
    gap: 12,
  },
  button: {
    minHeight: 48,
    borderRadius: 26,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 16, fontWeight: "600", textAlign: "center" },
  input: {
    backgroundColor: "#FBFCF7",
    minHeight: 48,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: color.line,
    color: color.ink,
    fontSize: 16,
    padding: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 18,
  },
  sheetHeader: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetBody: { padding: 22, gap: 16, paddingBottom: 56 },
  gate: {
    flexGrow: 1,
    padding: 20,
    gap: 18,
    backgroundColor: color.canvas,
  },
});
