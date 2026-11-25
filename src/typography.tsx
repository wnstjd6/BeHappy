import React, { createContext, useContext } from "react";
import {
  Platform,
  StyleSheet,
  Text as NativeText,
  TextInput as NativeInput,
  useWindowDimensions,
  type TextProps,
  type TextInputProps,
  type TextStyle,
} from "react-native";

const FontScale = createContext(1);

export function TypographyProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { fontScale } = useWindowDimensions();
  return <FontScale.Provider value={fontScale}>{children}</FontScale.Provider>;
}

// On iOS an already mounted Fabric paragraph can keep its old layout after a
// size-category change. Explicit point sizes update drawing and Yoga together.
function useIOSTextSize(props: TextProps | TextInputProps) {
  const scale = useContext(FontScale);
  if (Platform.OS !== "ios" || props.allowFontScaling === false) return {};
  const base: TextStyle = StyleSheet.flatten(props.style) ?? {};
  const maximum = props.maxFontSizeMultiplier;
  const factor = maximum && maximum >= 1 ? Math.min(scale, maximum) : scale;
  const sizes: TextStyle = { fontSize: (base.fontSize ?? 14) * factor };
  if (base.lineHeight != null) sizes.lineHeight = base.lineHeight * factor;
  return { allowFontScaling: false, style: [props.style, sizes] };
}

export function Text(props: TextProps) {
  return <NativeText {...props} {...useIOSTextSize(props)} />;
}

export function TextInput(props: TextInputProps) {
  return <NativeInput {...props} {...useIOSTextSize(props)} />;
}
