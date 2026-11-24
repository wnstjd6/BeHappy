import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { SymbolView } from "expo-symbols";
import { useRoom } from "./data";
import { color, useSubmit } from "./ui";

const calm = () => AccessibilityInfo.isReduceMotionEnabled();

// One small heart that rises once over the envelope after a nudge is sent.
export function FloatHeart({ onDone }: { onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, {
      toValue: 1,
      duration: 1100,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(onDone);
  }, []);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        heart.float,
        {
          opacity: v.interpolate({
            inputRange: [0, 0.15, 0.75, 1],
            outputRange: [0, 1, 1, 0],
          }),
          transform: [
            {
              translateY: v.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -46],
              }),
            },
            {
              scale: v.interpolate({
                inputRange: [0, 0.3, 1],
                outputRange: [0.5, 1.15, 0.9],
              }),
            },
          ],
        },
      ]}
    >
      <SymbolView
        name={{ ios: "heart.fill", android: "favorite" }}
        size={22}
        tintColor={color.heart}
      />
    </Animated.View>
  );
}

export function MissYouButton({ onSent }: { onSent?: () => void }) {
  const { write } = useRoom();
  const { busy, run } = useSubmit();
  const [sent, setSent] = useState(false);
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!sent) return;
    const id = setTimeout(() => setSent(false), 1800);
    return () => clearTimeout(id);
  }, [sent]);
  async function press() {
    const still = await calm();
    if (!still) {
      pop.setValue(0.86);
      Animated.spring(pop, {
        toValue: 1,
        friction: 3,
        useNativeDriver: true,
      }).start();
    }
    await run(async () => {
      await write("/nudge", {});
      setSent(true);
      if (!still) onSent?.();
    });
  }
  return (
    <Animated.View style={{ transform: [{ scale: pop }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sent ? "보고 싶어 보냈어요" : "보고 싶어 보내기"}
        disabled={busy}
        onPress={() => void press()}
        style={heart.button}
      >
        <SymbolView
          name={{ ios: sent ? "heart.fill" : "heart", android: "favorite" }}
          size={26}
          tintColor={color.heart}
        />
      </Pressable>
    </Animated.View>
  );
}

const heart = StyleSheet.create({
  float: { position: "absolute", top: 6, alignSelf: "center" },
  button: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: color.paper,
  },
});
