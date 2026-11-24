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

// After sending: the sheet slips into the envelope, a little bird flies in, picks it up
// and carries it away to the partner.
export function SendAway({ to, onDone }: { to: string; onDone: () => void }) {
  // One timeline drives every part, so the steps can never fall out of order.
  const t = useRef(new Animated.Value(0)).current;
  const wing = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let stopped = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (stopped) return;
      if (still) {
        setTimeout(onDone, 900);
        return;
      }
      const flap = Animated.loop(
        Animated.sequence([
          Animated.timing(wing, {
            toValue: 1,
            duration: 130,
            useNativeDriver: true,
          }),
          Animated.timing(wing, {
            toValue: 0,
            duration: 130,
            useNativeDriver: true,
          }),
        ]),
      );
      flap.start();
      Animated.timing(t, {
        toValue: 1,
        duration: 2800,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start(({ finished }) => {
        flap.stop();
        if (finished) onDone();
      });
    });
    return () => {
      stopped = true;
    };
  }, []);
  // 0–0.22 the sheet slips in, 0.22–0.52 the bird flies over, 0.62–1 it carries the envelope off.
  const slip = t.interpolate({
    inputRange: [0, 0.22, 1],
    outputRange: [0, 1, 1],
    easing: Easing.inOut(Easing.cubic),
  });
  const arrive = t.interpolate({
    inputRange: [0, 0.22, 0.52, 1],
    outputRange: [0, 0, 1, 1],
  });
  const carry = t.interpolate({
    inputRange: [0, 0.62, 1],
    outputRange: [0, 0, 1],
    easing: Easing.in(Easing.quad),
  });
  const away = (to: number) =>
    carry.interpolate({ inputRange: [0, 1], outputRange: [0, to] });
  return (
    <View
      accessibilityLabel={`새가 ${to}에게 편지를 전하러 가는 중`}
      style={send.stage}
    >
      <Animated.View
        style={[
          send.parcel,
          {
            opacity: carry.interpolate({
              inputRange: [0, 0.85, 1],
              outputRange: [1, 1, 0],
            }),
            transform: [
              { translateX: away(240) },
              { translateY: away(-300) },
              {
                scale: carry.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.35],
                }),
              },
              {
                rotate: carry.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0deg", "-12deg"],
                }),
              },
            ],
          },
        ]}
      >
        <Animated.View
          style={[
            send.sheet,
            {
              transform: [
                {
                  translateY: slip.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 64],
                  }),
                },
              ],
              // Fully tucked in by the end, so no edge peeks out below the envelope.
              opacity: slip.interpolate({
                inputRange: [0, 0.8, 1],
                outputRange: [1, 1, 0],
              }),
            },
          ]}
        >
          <Text style={send.line}>To. {to}</Text>
          <View style={send.rule} />
          <View style={[send.rule, { width: "60%" }]} />
        </Animated.View>
        <View style={{ marginTop: -24 }}>
          <Envelope label="봉투" note={"To. " + to} height={104} />
        </View>
      </Animated.View>
      <Animated.View
        style={[
          send.bird,
          {
            opacity: arrive.interpolate({
              inputRange: [0, 0.2, 1],
              outputRange: [0, 1, 1],
            }),
            transform: [
              {
                translateX: Animated.add(
                  arrive.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-200, 0],
                  }),
                  away(240),
                ),
              },
              {
                translateY: Animated.add(
                  arrive.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-160, 0],
                  }),
                  away(-300),
                ),
              },
              {
                scale: carry.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.6],
                }),
              },
              {
                scaleY: wing.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.72],
                }),
              },
              {
                rotate: wing.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["-6deg", "6deg"],
                }),
              },
            ],
          },
        ]}
      >
        <SymbolView
          name={{ ios: "bird.fill", android: "flutter_dash" }}
          size={52}
          tintColor={color.green}
        />
      </Animated.View>
      <Text style={send.done}>{to}에게 편지를 보냈어요</Text>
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
  // Small enough to look like something a bird could carry.
  parcel: { alignSelf: "center", width: 200 },
  // The bird hovers right above the envelope's seal before lifting it.
  bird: { position: "absolute", alignSelf: "center", bottom: 128 },
  stage: {
    height: 440,
    justifyContent: "flex-end",
    gap: 16,
    paddingBottom: 24,
  },
  sheet: {
    alignSelf: "center",
    width: "78%",
    height: 88,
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
