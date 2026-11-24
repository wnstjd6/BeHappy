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
            {n < children.length - 1 && <View style={step.line} />}
          </View>
          <View style={step.body}>{child}</View>
        </View>
      ))}
    </View>
  );
}

const step = StyleSheet.create({
  row: { flexDirection: "row", gap: 12 },
  rail: { width: 26, alignItems: "center" },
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
  line: { flex: 1, width: 1.5, backgroundColor: color.flap, marginVertical: 2 },
  body: { flex: 1, minHeight: 44, paddingTop: 2, paddingBottom: 12 },
});
