import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
} from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { wheelLanding } from "./meals";
import { Text } from "./typography";
import { Button, color, Hint, styles } from "./ui";

const fills = [color.envelope, color.cream, color.peach, color.faint];
function point(angle: number) {
  const rad = (angle * Math.PI) / 180;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}

export function MealWheel({ options }: { options: string[] }) {
  const [winner, setWinner] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const rotation = useRef(new Animated.Value(0)).current;
  const lastAngle = useRef(0);
  const locked = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      rotation.stopAnimation();
    };
  }, [rotation]);

  async function spin() {
    if (locked.current || options.length < 2) return;
    locked.current = true;
    setSpinning(true);
    setWinner(null);
    const index = Math.floor(Math.random() * options.length);
    const { rest, end } = wheelLanding(
      lastAngle.current,
      index,
      options.length,
    );
    const reduced = await AccessibilityInfo.isReduceMotionEnabled().catch(
      () => true,
    );
    if (!mounted.current) return;
    function finish() {
      if (!mounted.current) return;
      rotation.setValue(rest);
      lastAngle.current = rest;
      locked.current = false;
      setSpinning(false);
      setWinner(options[index]);
      AccessibilityInfo.announceForAccessibility(
        "오늘의 메뉴는 " + options[index],
      );
    }
    if (reduced) {
      finish();
      return;
    }
    Animated.timing(rotation, {
      toValue: end,
      duration: 2250 + Math.random() * 750,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) finish();
    });
  }

  const slice = 360 / options.length;
  const forward = rotation.interpolate({
    inputRange: [0, 360],
    outputRange: ["0deg", "360deg"],
  });
  const reverse = rotation.interpolate({
    inputRange: [0, 360],
    outputRange: ["0deg", "-360deg"],
  });
  return (
    <View style={{ gap: 8 }}>
      <View
        style={wheel.wheel}
        accessible
        accessibilityLabel={"메뉴 룰렛 후보, " + options.join(", ")}
      >
        <View style={{ width: "100%", aspectRatio: 1 }}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { transform: [{ rotate: forward }] },
            ]}
          >
            <Svg width="100%" height="100%" viewBox="0 0 200 200">
              {options.map((name, i) => {
                const a = point((i - 0.5) * slice),
                  b = point((i + 0.5) * slice);
                return (
                  <Path
                    key={name}
                    d={`M100 100 L${100 + 97 * a.x} ${100 + 97 * a.y} A97 97 0 0 1 ${100 + 97 * b.x} ${100 + 97 * b.y} Z`}
                    fill={fills[i % fills.length]}
                    stroke={color.canvas}
                    strokeWidth={2}
                  />
                );
              })}
              <Circle
                cx={100}
                cy={100}
                r={98}
                fill="none"
                stroke={color.line}
              />
              <Circle cx={100} cy={100} r={6} fill={color.green} />
              <Circle cx={100} cy={100} r={2} fill={color.cream} />
            </Svg>
            {options.map((name, i) => {
              const { x, y } = point(i * slice);
              return (
                <Animated.View
                  key={name}
                  style={[
                    wheel.label,
                    {
                      left: `${31 + x * (options.length > 4 ? 35 : 27)}%`,
                      top: `${36 + y * (options.length > 4 ? 35 : 27)}%`,
                      transform: [{ rotate: reverse }],
                    },
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={1.35}
                    // One line: shrink a long name, then cut it, never break mid-word.
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                    numberOfLines={1}
                    style={wheel.labelText}
                  >
                    {options.length > 4 ? i + 1 : name}
                  </Text>
                </Animated.View>
              );
            })}
          </Animated.View>
          <View pointerEvents="none" style={wheel.pointer}>
            <Svg width={20} height={22} viewBox="0 0 20 22">
              <Path
                d="M2 3 Q1 1 4 1 H16 Q19 1 18 3 L11.5 19 Q10 22 8.5 19 Z"
                fill={color.green}
              />
            </Svg>
          </View>
        </View>
      </View>
      {winner && (
        <View style={wheel.result}>
          <Hint>오늘의 메뉴</Hint>
          <Text style={styles.heading}>{winner}</Text>
        </View>
      )}
      <Button
        title={
          spinning ? "돌아가는 중…" : winner ? "다시 돌리기" : "룰렛 돌리기"
        }
        disabled={spinning}
        onPress={() => void spin()}
      />
    </View>
  );
}

const wheel = StyleSheet.create({
  wheel: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 280,
    marginTop: 8,
  },
  label: {
    position: "absolute",
    width: "38%",
    height: "28%",
    alignItems: "center",
    justifyContent: "center",
  },
  labelText: {
    textAlign: "center",
    fontSize: 15,
    fontWeight: "600",
    color: color.ink,
  },
  pointer: { position: "absolute", top: -5, alignSelf: "center" },
  result: { alignItems: "center", gap: 2, paddingVertical: 4 },
});
