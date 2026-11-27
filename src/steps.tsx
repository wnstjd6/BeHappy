import React from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "./typography";
import { color } from "./ui";

// Numbered stops joined by a thin line, so the walking order reads at a glance.
export function Steps({ children }: { children: React.ReactNode[] }) {
  const { fontScale } = useWindowDimensions();
  const diameter = Math.max(26, Math.ceil(20 * fontScale + 6));
  return (
    <View>
      {children.map((child, n) => (
        <View key={n} style={step.row}>
          <View style={[step.rail, { width: diameter }]}>
            <View
              style={[
                step.circle,
                {
                  width: diameter,
                  height: diameter,
                  borderRadius: diameter / 2,
                },
              ]}
            >
              <Text style={step.number}>{n + 1}</Text>
            </View>
            {n < children.length - 1 && (
              // A column of dots: RN can't dash a single border side on iOS.
              <View style={step.line}>
                {/* Absolutely placed so the dots never stretch the row. */}
                <View style={step.dots}>
                  {Array.from({ length: 30 }, (_, i) => (
                    <View key={i} style={step.dot} />
                  ))}
                </View>
              </View>
            )}
          </View>
          <View style={step.body}>{child}</View>
        </View>
      ))}
    </View>
  );
}

const step = StyleSheet.create({
  row: { flexDirection: "row", gap: 12 },
  rail: { alignItems: "center", paddingTop: 2 },
  circle: {
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: color.green,
    backgroundColor: color.paper,
  },
  number: { color: color.green, fontWeight: "700", fontSize: 15 },
  line: { flex: 1, width: 2, overflow: "hidden", marginVertical: 4 },
  dots: { position: "absolute", top: 0, left: 0, gap: 3 },
  dot: { width: 2, height: 3, borderRadius: 1, backgroundColor: color.green },
  body: { flex: 1, minHeight: 44, paddingBottom: 14 },
});
