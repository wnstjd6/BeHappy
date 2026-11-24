import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SymbolView } from "expo-symbols";
import { color, hand, radius } from "./ui";

export const FIRST_LINE = "오늘 네가 해 준 말 중에, 아직 생각나는 게 있어.";

// A folded pea-green envelope with a cream sheet peeking out of it.
// `line` is what shows on the sheet; leave it out for a sealed envelope.
export function Envelope({
  line,
  stamp,
  height = 164,
  onPress,
  label,
}: {
  line?: string;
  stamp?: string;
  height?: number;
  onPress?: () => void;
  label: string;
}) {
  const [width, setWidth] = useState(0);
  const body = Math.round(height * 0.56);
  // The flap is a square turned 45°, clipped by the envelope, so its tip meets the middle.
  const side = width / Math.SQRT2;
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "image"}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={({ pressed }) => [{ height, opacity: pressed ? 0.85 : 1 }]}
    >
      {line !== undefined && (
        <View style={[env.sheet, { height: height - body * 0.4 }]}>
          <Text style={env.line} numberOfLines={2}>
            {line}
          </Text>
        </View>
      )}
      <View style={[env.body, { height: body }]}>
        {width > 0 && (
          <View
            style={[
              env.flap,
              {
                width: side,
                height: side,
                left: (width - side) / 2,
                top: -side / 2 - body * 0.12,
              },
            ]}
          />
        )}
        <View style={env.seal}>
          <SymbolView
            name={{ ios: "heart.fill", android: "favorite" }}
            size={18}
            tintColor={color.heart}
          />
        </View>
        {!!stamp && (
          <View style={env.stamp}>
            <Text style={env.stampText}>{stamp}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const env = StyleSheet.create({
  sheet: {
    position: "absolute",
    top: 0,
    left: 18,
    right: 18,
    backgroundColor: color.cream,
    borderRadius: radius.photo,
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  line: { fontFamily: hand, fontSize: 20, lineHeight: 25, color: color.ink },
  body: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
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
    top: "38%",
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: color.cream,
    alignItems: "center",
    justifyContent: "center",
  },
  stamp: {
    position: "absolute",
    right: 12,
    bottom: 10,
    borderWidth: 1.5,
    borderColor: color.green,
    borderRadius: radius.photo,
    paddingHorizontal: 8,
    paddingVertical: 2,
    transform: [{ rotate: "-4deg" }],
  },
  stampText: { fontFamily: hand, fontSize: 20, color: color.green },
});
