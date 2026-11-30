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
const webWrapping: TextStyle &
  Pick<React.CSSProperties, "wordBreak" | "overflowWrap"> = {
  wordBreak: "keep-all",
  overflowWrap: "anywhere",
};

export function TypographyProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { fontScale } = useWindowDimensions();
  return <FontScale.Provider value={fontScale}>{children}</FontScale.Provider>;
}

function useTextLayout(props: TextProps | TextInputProps, multiline: boolean) {
  const scale = useContext(FontScale);
  if (Platform.OS === "web" && multiline)
    return { style: [webWrapping, props.style] };
  if (Platform.OS === "android" && multiline)
    return {
      textBreakStrategy: props.textBreakStrategy ?? ("balanced" as const),
    };
  if (Platform.OS !== "ios") return {};
  const lineBreakStrategyIOS =
    props.lineBreakStrategyIOS ?? (multiline ? "hangul-word" : undefined);
  if (props.allowFontScaling === false) return { lineBreakStrategyIOS };
  // Explicit point sizes update drawing and Yoga together on Dynamic Type changes.
  const base: TextStyle = StyleSheet.flatten(props.style) ?? {};
  const maximum = props.maxFontSizeMultiplier;
  const factor = maximum && maximum >= 1 ? Math.min(scale, maximum) : scale;
  const sizes: TextStyle = { fontSize: (base.fontSize ?? 14) * factor };
  if (base.lineHeight != null) sizes.lineHeight = base.lineHeight * factor;
  return { lineBreakStrategyIOS, allowFontScaling: false, style: [props.style, sizes] };
}

export function Text(props: TextProps) {
  const layout = useTextLayout(props, props.numberOfLines !== 1);
  return <NativeText {...props} {...layout} />;
}

export function TextInput(props: TextInputProps) {
  const layout = useTextLayout(props, !!props.multiline);
  return <NativeInput {...props} {...layout} />;
}
