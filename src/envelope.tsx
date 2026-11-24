import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SymbolView } from "expo-symbols";
import { color, hand, radius } from "./ui";

export const FIRST_LINE = "오늘 네가 해 준 말 중에, 아직 생각나는 게 있어.";

// A closed pea-green envelope: flap down, heart seal, a handwritten note on the front.
export function Envelope({
  note,
  stamp,
  title,
  height = 120,
  onPress,
  label,
}: {
  note?: string;
  stamp?: string;
  title?: string;
  height?: number;
  onPress?: () => void;
  label: string;
}) {
  const [width, setWidth] = useState(0);
  // The flap is a square turned 45°, clipped by the envelope, so its tip meets the seal.
  const side = width / Math.SQRT2;
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "image"}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={({ pressed }) => [
        env.body,
        { height, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      {width > 0 && (
        <View
          style={[
            env.flap,
            {
              width: side,
              height: side,
              left: (width - side) / 2,
              top: -side / 2 - height * 0.08,
            },
          ]}
        />
      )}
      <View style={[env.seal, { top: height * 0.36 - 17 }]}>
        <SymbolView
          name={{ ios: "heart.fill", android: "favorite" }}
          size={18}
          tintColor={color.heart}
        />
      </View>
      {!!title && (
        <Text style={env.title} numberOfLines={1}>
          {title}
        </Text>
      )}
      {!!note && <Text style={env.note}>{note}</Text>}
      {!!stamp && (
        <View style={env.stamp}>
          <Text style={env.stampText}>{stamp}</Text>
        </View>
      )}
    </Pressable>
  );
}

// After sending: the sheet slips into the envelope, which then flies off once.
export function SendAway({ to, onDone }: { to: string; onDone: () => void }) {
  const slip = useRef(new Animated.Value(0)).current;
  const fly = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (still) {
        setTimeout(onDone, 700);
        return;
      }
      Animated.sequence([
        Animated.timing(slip, {
          toValue: 1,
          duration: 650,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.delay(180),
        Animated.timing(fly, {
          toValue: 1,
          duration: 560,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(onDone);
    });
  }, []);
  return (
    <View accessibilityLabel="편지를 봉투에 넣어 보내는 중" style={send.stage}>
      <Animated.View
        style={{
          gap: 0,
          opacity: fly.interpolate({
            inputRange: [0, 0.8, 1],
            outputRange: [1, 1, 0],
          }),
          transform: [
            {
              translateY: fly.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -420],
              }),
            },
            {
              rotate: fly.interpolate({
                inputRange: [0, 1],
                outputRange: ["0deg", "-10deg"],
              }),
            },
          ],
        }}
      >
        <Animated.View
          style={[
            send.sheet,
            {
              transform: [
                {
                  translateY: slip.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 130],
                  }),
                },
              ],
            },
          ]}
        >
          <Text style={send.line}>To. {to}</Text>
          <View style={send.rule} />
          <View style={send.rule} />
          <View style={[send.rule, { width: "60%" }]} />
        </Animated.View>
        <View style={{ marginTop: -40 }}>
          <Envelope label="봉투" note={"To. " + to} />
        </View>
      </Animated.View>
      <Text style={send.done}>편지를 보냈어요</Text>
    </View>
  );
}

const env = StyleSheet.create({
  body: {
    backgroundColor: color.envelope,
    borderRadius: radius.card,
    overflow: "hidden",
  },
  flap: {
    position: "absolute",
    backgroundColor: color.flap,
    transform: [{ rotate: "45deg" }],
    borderRadius: radius.photo,
  },
  seal: {
    position: "absolute",
    alignSelf: "center",
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: color.cream,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 34,
    textAlign: "center",
    fontSize: 15,
    fontWeight: "700",
    color: color.ink,
  },
  note: {
    position: "absolute",
    left: 16,
    bottom: 8,
    fontFamily: hand,
    fontSize: 21,
    color: color.ink,
  },
  stamp: {
    position: "absolute",
    right: 12,
    bottom: 8,
    borderWidth: 1.5,
    borderColor: color.green,
    borderRadius: radius.photo,
    paddingHorizontal: 8,
    paddingVertical: 1,
    transform: [{ rotate: "-4deg" }],
  },
  stampText: { fontFamily: hand, fontSize: 19, color: color.green },
});

const send = StyleSheet.create({
  stage: {
    height: 420,
    justifyContent: "flex-end",
    gap: 16,
    paddingBottom: 24,
  },
  sheet: {
    alignSelf: "center",
    width: "74%",
    height: 150,
    backgroundColor: color.cream,
    borderRadius: radius.photo,
    borderWidth: 1,
    borderColor: color.line,
    padding: 16,
    gap: 12,
  },
  line: { fontFamily: hand, fontSize: 21, color: color.ink },
  rule: { height: 1.5, backgroundColor: color.line, width: "100%" },
  done: {
    alignSelf: "center",
    fontSize: 16,
    fontWeight: "600",
    color: color.ink,
  },
});
