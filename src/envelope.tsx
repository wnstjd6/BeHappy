import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "./typography";
import { SymbolView } from "expo-symbols";
import { color, hand, radius } from "./ui";
import { HandReplay, type Paper, type Stroke } from "./handwriting";

export const FIRST_LINE = "오늘 네가 해 준 말 중에, 아직 생각나는 게 있어.";

// A closed pea-green envelope: flap down, heart seal, a handwritten note on the front.
export function Envelope({
  note,
  stamp,
  title,
  action,
  height: requestedHeight,
  onPress,
  label,
  fresh = false,
}: {
  // A letter waiting to be read: the seal beats softly.
  fresh?: boolean;
  note?: string;
  stamp?: string;
  title?: string;
  action?: string;
  height?: number;
  onPress?: () => void;
  label: string;
}) {
  const [width, setWidth] = useState(0);
  const screen = useWindowDimensions();
  // Size the flap from the envelope width and leave room below it on shorter phones.
  const height =
    requestedHeight ??
    Math.round(
      Math.max(
        132,
        Math.min(
          224,
          (width || screen.width - 40) * 0.57,
          screen.height * 0.28,
        ),
      ),
    );
  const beat = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!fresh) return;
    let loop: Animated.CompositeAnimation | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (still) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(beat, {
            toValue: 1.18,
            duration: 220,
            useNativeDriver: true,
          }),
          Animated.timing(beat, {
            toValue: 1,
            duration: 220,
            useNativeDriver: true,
          }),
          Animated.delay(1400),
        ]),
      );
      loop.start();
    });
    return () => {
      loop?.stop();
      beat.setValue(1);
    };
  }, [fresh, beat]);
  // A triangle lid from the top edge to just past the middle, the seal at its tip.
  const lid = Math.round(height * 0.56);
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "image"}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={({ pressed }) => [
        env.body,
        action ? { minHeight: height, paddingTop: lid + 21 } : { height },
        { opacity: pressed ? 0.85 : 1 },
      ]}
    >
      {width > 0 && (
        <View
          style={[
            env.lid,
            {
              borderLeftWidth: width / 2,
              borderRightWidth: width / 2,
              borderTopWidth: lid,
            },
          ]}
        />
      )}
      <Animated.View
        style={[env.seal, { top: lid - 19, transform: [{ scale: beat }] }]}
      >
        <SymbolView
          name={{ ios: "heart.fill", android: "favorite" }}
          size={20}
          tintColor={color.heart}
        />
      </Animated.View>
      {!!title && (
        <Text style={env.title} numberOfLines={1}>
          {title}
        </Text>
      )}
      {action ? (
        <View style={env.address}>
          {!!note && <Text style={env.recipient}>{note}</Text>}
          <View style={env.action}>
            <Text style={env.actionText}>{action}</Text>
            <SymbolView
              name={{ ios: "chevron.right", android: "chevron_right" }}
              size={14}
              tintColor={color.green}
            />
          </View>
        </View>
      ) : (
        !!note && <Text style={env.note}>{note}</Text>
      )}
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
const W = 270,
  H = 176,
  LID = Math.round(H * 0.56);

export function SendAway({
  to,
  title,
  body,
  strokes,
  paper,
  onDone,
}: {
  to: string;
  title?: string;
  body: string;
  // A handwritten letter shows its own writing on the sheet going in.
  strokes?: Stroke[];
  paper?: Paper;
  onDone: () => void;
}) {
  // Height left on the sheet for a handwritten letter's preview.
  const [room, setRoom] = useState(0);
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
        duration: 4000,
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
  // 0–.1 lid opens, .1–.38 the letter slides in, .38–.48 lid closes,
  // .5–.72 the bird flies over, .78–1 it carries the envelope off.
  // The native driver ignores `easing` in interpolate, so each segment is
  // spread into eased sample points instead.
  const at = (
    input: number[],
    output: number[],
    easing = Easing.inOut(Easing.cubic),
  ) => {
    const inputRange = [input[0]],
      outputRange = [output[0]];
    for (let i = 1; i < input.length; i++)
      for (let k = 1; k <= 12; k++) {
        inputRange.push(input[i - 1] + ((input[i] - input[i - 1]) * k) / 12);
        outputRange.push(
          output[i - 1] + (output[i] - output[i - 1]) * easing(k / 12),
        );
      }
    return t.interpolate({ inputRange, outputRange, extrapolate: "clamp" });
  };
  const lid = at([0, 0.09, 0.34, 0.43], [0, 1, 1, 0]);
  const slide = at([0.09, 0.34], [0, 1]);
  // The heart sticker comes down big, presses on, and settles a little crooked.
  const stick = at(
    [0.45, 0.53, 0.57, 0.6],
    [0, 0.92, 1.08, 1],
    Easing.out(Easing.quad),
  );
  const arrive = at([0.6, 0.78], [0, 1], Easing.out(Easing.cubic));
  const carry = at([0.82, 1], [0, 1], Easing.in(Easing.quad));
  const away = (x: number) =>
    carry.interpolate({ inputRange: [0, 1], outputRange: [0, x] });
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
              { translateX: away(230) },
              { translateY: away(-320) },
              {
                scale: carry.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.3],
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
        {/* Open lid: folded up behind the letter. */}
        <Animated.View
          style={[
            send.lidOpen,
            {
              transform: [
                {
                  scaleY: lid.interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [0, 0, 1],
                  }),
                },
              ],
            },
          ]}
        />
        <View style={send.back} />
        {/* The real letter, smaller than the envelope, sliding down into it. */}
        <Animated.View
          style={[
            send.sheet,
            {
              // Tucked away once inside, so nothing shows beside the closed lid.
              opacity: at([0.36, 0.4], [1, 0]),
              transform: [
                {
                  translateY: slide.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-118, 8],
                  }),
                },
              ],
            },
          ]}
        >
          <Text style={send.to}>To. {to}</Text>
          {!!title && (
            <Text style={send.title} numberOfLines={1}>
              {title}
            </Text>
          )}
          {strokes?.length ? (
            <View
              style={{ flex: 1, overflow: "hidden" }}
              onLayout={(e) => setRoom(e.nativeEvent.layout.height)}
            >
              {room > 0 && (
                <HandReplay strokes={strokes} paper={paper} still fit={room} />
              )}
            </View>
          ) : (
            <Text style={send.body} numberOfLines={title ? 4 : 5}>
              {body}
            </Text>
          )}
        </Animated.View>
        {/* Front pocket, cut in a V where the closed lid lies. */}
        <View style={send.pocket} />
        <View style={send.pocketLeft} />
        <View style={send.pocketRight} />
        {/* Closed lid: folds down over the pocket, then the heart seal goes on. */}
        <Animated.View
          style={[
            send.lidClosed,
            {
              transform: [
                {
                  scaleY: lid.interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [1, 0, 0],
                  }),
                },
              ],
            },
          ]}
        />
        <Animated.View
          style={[
            send.seal,
            {
              opacity: stick.interpolate({
                inputRange: [0, 0.05, 1.08],
                outputRange: [0, 1, 1],
              }),
              transform: [
                {
                  translateY: stick.interpolate({
                    inputRange: [0, 0.92, 1.08],
                    outputRange: [-46, 0, 0],
                  }),
                },
                {
                  scale: stick.interpolate({
                    inputRange: [0, 0.92, 1.08],
                    outputRange: [1.9, 0.9, 1.06],
                  }),
                },
                {
                  rotate: stick.interpolate({
                    inputRange: [0, 1.08],
                    outputRange: ["-24deg", "-8deg"],
                  }),
                },
              ],
            },
          ]}
        >
          <SymbolView
            name={{ ios: "heart.fill", android: "favorite" }}
            size={30}
            tintColor={color.heart}
          />
        </Animated.View>
        <Text style={send.note}>To. {to}</Text>
        {/* The bird rides inside the parcel, so it can never drift apart from it. */}
        <Animated.View
          style={[
            send.bird,
            {
              opacity: arrive.interpolate({
                inputRange: [0, 0.15, 1],
                outputRange: [0, 1, 1],
              }),
              transform: [
                {
                  translateX: arrive.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-210, 0],
                  }),
                },
                {
                  translateY: arrive.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-170, 0],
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
            size={54}
            tintColor={color.green}
          />
        </Animated.View>
      </Animated.View>
      <Text style={send.done}>{to}에게 편지를 보냈어요</Text>
    </View>
  );
}

const env = StyleSheet.create({
  address: {
    marginTop: "auto",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 16,
    rowGap: 4,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  recipient: {
    flexShrink: 1,
    fontFamily: hand,
    fontSize: 24,
    color: color.ink,
  },
  action: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginLeft: "auto",
  },
  actionText: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: "600",
    color: color.green,
  },
  body: {
    backgroundColor: color.envelope,
    borderRadius: radius.card,
    overflow: "hidden",
  },
  lid: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 0,
    height: 0,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: color.flap,
  },
  seal: {
    position: "absolute",
    alignSelf: "center",
    width: 38,
    height: 38,
    borderRadius: 19,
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

// Triangles drawn with borders; the lid flips on its top (closed) or bottom (open) edge.
const lidShape = {
  position: "absolute" as const,
  left: 0,
  width: 0,
  height: 0,
  borderLeftWidth: W / 2,
  borderRightWidth: W / 2,
  borderLeftColor: "transparent",
  borderRightColor: "transparent",
};
const send = StyleSheet.create({
  stage: {
    height: 470,
    justifyContent: "flex-end",
    gap: 18,
    paddingBottom: 24,
  },
  parcel: { alignSelf: "center", width: W, height: H },
  back: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.flap,
    borderRadius: radius.card,
  },
  lidOpen: {
    ...lidShape,
    top: -LID,
    borderBottomWidth: LID,
    borderBottomColor: color.flap,
    transformOrigin: "bottom",
  },
  lidClosed: {
    ...lidShape,
    top: 0,
    borderTopWidth: LID,
    borderTopColor: color.flap,
    transformOrigin: "top",
  },
  pocketLeft: {
    position: "absolute",
    top: 0,
    left: 0,
    borderTopWidth: LID,
    borderTopColor: "transparent",
    borderLeftWidth: W / 2,
    borderLeftColor: color.envelope,
  },
  pocketRight: {
    position: "absolute",
    top: 0,
    left: W / 2,
    borderTopWidth: LID,
    borderTopColor: "transparent",
    borderRightWidth: W / 2,
    borderRightColor: color.envelope,
  },
  pocket: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: H - LID,
    backgroundColor: color.envelope,
    borderBottomLeftRadius: radius.card,
    borderBottomRightRadius: radius.card,
  },
  sheet: {
    position: "absolute",
    left: 22,
    right: 22,
    top: 10,
    height: H - 26,
    backgroundColor: color.cream,
    borderRadius: radius.photo,
    borderWidth: 1,
    borderColor: color.line,
    padding: 12,
    gap: 4,
  },
  to: { fontFamily: hand, fontSize: 18, color: color.ink },
  title: { fontSize: 14, fontWeight: "700", color: color.ink },
  body: { fontSize: 13, lineHeight: 19, color: color.ink },
  // A die-cut sticker: the heart on a cream edge.
  seal: {
    position: "absolute",
    alignSelf: "center",
    top: LID - 24,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: color.cream,
    borderWidth: 1,
    borderColor: color.line,
    alignItems: "center",
    justifyContent: "center",
  },
  note: {
    position: "absolute",
    left: 14,
    bottom: 8,
    fontFamily: hand,
    fontSize: 20,
    color: color.ink,
  },
  // Feet on the envelope's top edge, so it lifts the letter from the top.
  bird: { position: "absolute", top: -44, alignSelf: "center" },
  done: {
    alignSelf: "center",
    fontSize: 16,
    fontWeight: "600",
    color: color.ink,
  },
});
