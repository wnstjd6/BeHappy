import { RoomPhoto } from "./room-photo";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  View,
  useWindowDimensions,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { Text, TextInput } from "./typography";
import { SafeAreaView } from "react-native-safe-area-context";
import { SymbolView } from "expo-symbols";
import { memberName, useRoom, type Photo } from "./data";
export const color = {
  green: "#476443",
  // Lighter and deeper steps of green; white text stays at 4.5:1 or more.
  greenLight: "#5E7F58",
  greenDeep: "#2C4229",
  mint: "#E6F0D7",
  faint: "#EFF3E7",
  canvas: "#FCFBF5",
  peach: "#FBE9DF",
  ink: "#2D382C",
  muted: "#5C6856",
  line: "#DDE3D3",
  paper: "#FFFFFF",
  // Letter world: cream sheet, pea-green envelope, one coral heart seal.
  cream: "#FFF8E9",
  envelope: "#DCE8C8",
  flap: "#CBDCB1",
  heart: "#E3836A",
  // Dark veil for small labels on top of photos.
  scrim: "rgba(45,56,44,0.72)",
};
// Handwriting is only for date stamps and short notes; body text stays system.
export const hand = "NanumPenScript";
export const radius = { card: 12, control: 10, photo: 8 };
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
export function Card({ children }: { children: React.ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}
export function Disclosure({
  label,
  expanded,
  onPress,
}: {
  label: string;
  expanded: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded }}
      onPress={onPress}
      style={[styles.row, { minHeight: 44, paddingVertical: 6 }]}
    >
      <Text style={[styles.bold, { flex: 1, color: color.green }]}>
        {label}
      </Text>
      <SymbolView
        name={
          expanded
            ? { ios: "chevron.up", android: "expand_less" }
            : { ios: "chevron.down", android: "expand_more" }
        }
        size={15}
        tintColor={color.green}
      />
    </Pressable>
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
        secondary && styles.secondary,
        { opacity: disabled ? 0.5 : pressed ? 0.76 : 1 },
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          { color: secondary ? color.ink : color.paper },
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Stars({
  value,
  onChange,
  size = 16,
}: {
  value: number;
  onChange?: (stars: number) => void;
  size?: number;
}) {
  return (
    <View
      accessible={!onChange}
      accessibilityRole={onChange ? undefined : "text"}
      accessibilityLabel={"별점 " + value + "점"}
      style={{ flexDirection: "row" }}
    >
      {[1, 2, 3, 4, 5].map((n) => {
        const half = value >= n - 0.5 && value < n;
        const star = (
          <SymbolView
            name={{
              ios:
                n <= value
                  ? "star.fill"
                  : half
                    ? "star.leadinghalf.filled"
                    : "star",
              android:
                n <= value ? "star" : half ? "star_half" : "star_outline",
            }}
            size={size}
            tintColor={
              n <= value || half
                ? color.green
                : onChange
                  ? color.muted
                  : color.line
            }
          />
        );
        return onChange ? (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={n + "점"}
            onPress={() => onChange(n)}
            style={{
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {star}
          </Pressable>
        ) : (
          <View key={n} style={{ marginRight: 2 }}>
            {star}
          </View>
        );
      })}
    </View>
  );
}
// With a label, the label sits tight on its field so the pair reads as one.
export function Entry({
  label,
  ...props
}: TextInputProps & { label?: string }) {
  const { fontScale } = useWindowDimensions();
  if (label)
    return (
      <View style={{ gap: 6 }}>
        <Text style={styles.bold}>{label}</Text>
        <Entry {...props} />
      </View>
    );
  if (props.multiline)
    return (
      <TextInput
        placeholderTextColor={placeholder}
        {...props}
        style={[
          styles.input,
          { minHeight: 110, textAlignVertical: "top" },
          props.style,
        ]}
      />
    );
  // iOS lays a native placeholder out below centre on first mount, so a
  // single-line field draws its own; typed text centres fine at a fixed height.
  return (
    <View>
      <TextInput
        {...props}
        placeholder={undefined}
        accessibilityHint={props.accessibilityHint ?? props.placeholder}
        style={[
          styles.input,
          { minHeight: Math.max(48, 24 * fontScale + 20), paddingVertical: 6 },
          props.style,
        ]}
      />
      {!props.value && !!props.placeholder && (
        <View pointerEvents="none" style={styles.placeholder}>
          <Text numberOfLines={1} style={{ fontSize: 16, color: placeholder }}>
            {props.placeholder}
          </Text>
        </View>
      )}
    </View>
  );
}
const placeholder = "#69756C";
export function Screen({
  children,
  scrollRef,
}: {
  children: React.ReactNode;
  scrollRef?: React.Ref<ScrollView>;
}) {
  const { error } = useRoom();
  return (
    <ScrollView
      ref={scrollRef}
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
  const [keyboardOpen, setKeyboardOpen] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () =>
      setKeyboardOpen(true),
    );
    const hidden = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboardOpen(false),
    );
    setKeyboardOpen(Keyboard.isVisible());
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: color.canvas }}>
        <View style={styles.sheetHeader}>
          <H>{title}</H>
          <View style={styles.sheetActions}>
            {keyboardOpen && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="키보드 내리기"
                onPress={() => Keyboard.dismiss()}
                style={styles.sheetAction}
              >
                <SymbolView
                  name={{
                    ios: "keyboard.chevron.compact.down",
                    android: "keyboard_hide",
                  }}
                  size={20}
                  tintColor={color.green}
                />
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={styles.sheetAction}
            >
              <Text style={{ color: color.green, fontSize: 17 }}>닫기</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.sheetViewport}>
          <ScrollView
            contentInsetAdjustmentBehavior="never"
            automaticallyAdjustKeyboardInsets
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.sheetBody}
          >
            {children}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
export function Pic({
  photo,
  style,
  resizeMode = "cover",
}: {
  photo: Photo;
  style?: ViewStyle;
  resizeMode?: "cover" | "contain";
}) {
  const { token } = useRoom();
  return (
    <View
      style={[
        {
          borderRadius: radius.photo,
          overflow: "hidden",
          backgroundColor: color.faint,
          aspectRatio: 1,
        },
        style,
      ]}
    >
      <RoomPhoto
        id={photo.id}
        token={token}
        accessibilityLabel={photo.caption || "공유한 사진"}
        resizeMode={resizeMode}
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
      <Hint>
        코드는 24시간 동안 한 번 쓸 수 있어요. 만료되면 여기서 새 코드를 확인해
        주세요.
      </Hint>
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
  // On an iPad the column stays phone-like instead of stretching edge to edge.
  page: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 44,
    gap: 18,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  title: {
    flexShrink: 1,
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
    flexShrink: 1,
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
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    padding: 18,
    gap: 12,
  },
  button: {
    minHeight: 48,
    borderRadius: radius.control,
    backgroundColor: color.green,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  secondary: {
    backgroundColor: color.paper,
    borderWidth: 1,
    borderColor: color.line,
  },
  buttonText: { fontSize: 16, fontWeight: "600", textAlign: "center" },
  input: {
    backgroundColor: "#FBFCF7",
    minHeight: 48,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    color: color.ink,
    fontSize: 16,
    padding: 12,
  },
  placeholder: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: "center",
    paddingHorizontal: 13,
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
    flexShrink: 0,
    minHeight: 72,
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 12,
    backgroundColor: color.canvas,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.line,
  },
  sheetActions: {
    flexDirection: "row",
    flexShrink: 0,
    alignItems: "center",
  },
  sheetAction: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetViewport: {
    flex: 1,
    marginTop: 8,
    overflow: "hidden",
  },
  sheetBody: {
    padding: 22,
    gap: 16,
    paddingBottom: 56,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  gate: {
    flexGrow: 1,
    padding: 20,
    gap: 18,
    backgroundColor: color.canvas,
  },
});
