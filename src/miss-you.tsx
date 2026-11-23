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
import { useRoom } from "./data";
import { color, radius, useSubmit } from "./ui";

const drift = [-26, -10, 4, 18, -18, 10];

function Burst({ onDone }: { onDone: () => void }) {
  const values = useRef(drift.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    Animated.stagger(
      60,
      values.map((v) =>
        Animated.timing(v, {
          toValue: 1,
          duration: 900,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ),
    ).start(onDone);
  }, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {values.map((v, i) => (
        <Animated.View
          key={i}
          style={[
            hearts.heart,
            {
              opacity: v.interpolate({
                inputRange: [0, 0.7, 1],
                outputRange: [1, 1, 0],
              }),
              transform: [
                { translateX: drift[i] },
                {
                  translateY: v.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -70 - i * 8],
                  }),
                },
                {
                  scale: v.interpolate({
                    inputRange: [0, 0.3, 1],
                    outputRange: [0.4, 1.15, 0.8],
                  }),
                },
              ],
            },
          ]}
        >
          <SymbolView
            name={{ ios: "heart.fill", android: "favorite" }}
            size={i % 2 ? 14 : 18}
            tintColor={color.green}
          />
        </Animated.View>
      ))}
    </View>
  );
}

export function MissYouButton() {
  const { write } = useRoom();
  const { busy, run } = useSubmit();
  const [bursts, setBursts] = useState<number[]>([]);
  const [sent, setSent] = useState(false);
  const pop = useRef(new Animated.Value(1)).current;
  const next = useRef(0);
  useEffect(() => {
    if (!sent) return;
    const id = setTimeout(() => setSent(false), 1800);
    return () => clearTimeout(id);
  }, [sent]);
  async function press() {
    if (!(await AccessibilityInfo.isReduceMotionEnabled())) {
      setBursts((all) => [...all, next.current++]);
      pop.setValue(0.88);
      Animated.spring(pop, {
        toValue: 1,
        friction: 3,
        useNativeDriver: true,
      }).start();
    }
    await run(async () => {
      await write("/nudge", {});
      setSent(true);
    });
  }
  return (
    <View>
      {bursts.map((id) => (
        <Burst
          key={id}
          onDone={() => setBursts((all) => all.filter((b) => b !== id))}
        />
      ))}
      <Animated.View style={{ transform: [{ scale: pop }] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="보고 싶어 보내기"
          disabled={busy}
          onPress={() => void press()}
          style={hearts.button}
        >
          <SymbolView
            name={{
              ios: sent ? "heart.fill" : "heart",
              android: "favorite",
            }}
            size={16}
            tintColor={sent ? color.green : color.ink}
          />
          <Text style={hearts.label}>{sent ? "보냈어요" : "보고 싶어"}</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const hearts = StyleSheet.create({
  heart: { position: "absolute", top: 8, left: "50%", marginLeft: -9 },
  button: {
    flexDirection: "row",
    gap: 6,
    minHeight: 44,
    alignItems: "center",
    paddingHorizontal: 12,
    borderRadius: radius.control,
    backgroundColor: color.paper,
  },
  label: { fontWeight: "600", color: color.ink },
});
