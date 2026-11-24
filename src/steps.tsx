import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { color } from "./ui";

// Numbered stops joined by a thin line, so the walking order reads at a glance.
export function Steps({ children }: { children: React.ReactNode[] }) {
  return (
    <View>
      {children.map((child, n) => (
        <View key={n} style={step.row}>
          <View style={step.rail}>
            <Text style={step.number}>{n + 1}</Text>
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
  rail: { width: 26, alignItems: "center", paddingTop: 2 },
  number: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: color.green,
    backgroundColor: color.paper,
    color: color.green,
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 23,
    overflow: "hidden",
  },
  line: { flex: 1, width: 2, overflow: "hidden", marginVertical: 4 },
  dots: { position: "absolute", top: 0, left: 0, gap: 3 },
  dot: { width: 2, height: 3, borderRadius: 1, backgroundColor: color.green },
  body: { flex: 1, minHeight: 44, paddingBottom: 14 },
});
