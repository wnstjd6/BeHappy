import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  PanResponder,
  Pressable,
  Text,
  View,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { color, styles } from "./ui";

// One stroke is [[x, y, ms], ...]; x and y are in canvas widths so any screen
// size redraws the same shape, ms counts from the letter's first touch.
export type Stroke = number[][];

const ink = {
  stroke: color.ink,
  strokeWidth: 3,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  fill: "none",
} as const;
const path = (s: Stroke, w: number) =>
  s.length === 1
    ? `M${s[0][0] * w} ${s[0][1] * w}l0.1 0`
    : "M" + s.map(([x, y]) => `${x * w} ${y * w}`).join("L");

export function HandCanvas({
  strokes,
  onChange,
}: {
  strokes: Stroke[];
  onChange: (s: Stroke[]) => void;
}) {
  const [width, setWidth] = useState(0),
    [live, setLive] = useState<Stroke | null>(null);
  // Refs so the responder, made once, always sees the latest values.
  const at = useRef({
    width,
    strokes,
    onChange,
    t0: 0,
    live: null as Stroke | null,
  });
  at.current.width = width;
  at.current.strokes = strokes;
  at.current.onChange = onChange;
  const point = (x: number, y: number): number[] => {
    const w = at.current.width || 1;
    return [x / w, y / w, Date.now() - at.current.t0];
  };
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      // Keep the sheet from scrolling away while writing.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const prev = at.current.strokes.at(-1)?.at(-1)?.[2];
        // Continue the clock after the last stroke, with a short pause.
        at.current.t0 = Date.now() - (prev === undefined ? 0 : prev + 400);
        at.current.live = [
          point(e.nativeEvent.locationX, e.nativeEvent.locationY),
        ];
        setLive(at.current.live);
      },
      onPanResponderMove: (e) => {
        if (!at.current.live) return;
        at.current.live = [
          ...at.current.live,
          point(e.nativeEvent.locationX, e.nativeEvent.locationY),
        ];
        setLive(at.current.live);
      },
      onPanResponderRelease: () => {
        if (at.current.live)
          at.current.onChange([...at.current.strokes, at.current.live]);
        at.current.live = null;
        setLive(null);
      },
    }),
  ).current;
  return (
    <View style={{ gap: 10 }}>
      <View
        accessible
        accessibilityLabel="손글씨 쓰는 칸"
        accessibilityHint="손가락으로 편지를 써 주세요."
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height: 320 }}
        {...responder.panHandlers}
      >
        {width > 0 && (
          <Svg width={width} height={320} pointerEvents="none">
            {[...strokes, ...(live ? [live] : [])].map((s, i) => (
              <Path key={i} d={path(s, width)} {...ink} />
            ))}
          </Svg>
        )}
        {!strokes.length && !live && (
          <Text
            pointerEvents="none"
            style={[styles.hint, { position: "absolute", top: 8, left: 0 }]}
          >
            여기에 손가락으로 써 주세요.
          </Text>
        )}
      </View>
      <View style={[styles.row, { justifyContent: "flex-end", gap: 18 }]}>
        <Link
          title="한 획 지우기"
          disabled={!strokes.length}
          onPress={() => onChange(strokes.slice(0, -1))}
        />
        <Link
          title="모두 지우기"
          disabled={!strokes.length}
          onPress={() => onChange([])}
        />
      </View>
    </View>
  );
}

function Link({
  title,
  disabled,
  onPress,
}: {
  title: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={12}
      onPress={onPress}
      style={{ minHeight: 44, justifyContent: "center" }}
    >
      <Text
        style={[styles.bold, { color: disabled ? color.line : color.green }]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

// Long pauses between strokes shrink, and a slow letter speeds up, so a
// replay feels like watching it being written without the waiting.
function timeline(strokes: Stroke[]) {
  let shift = 0,
    last = 0;
  const timed = strokes.map((s) => {
    const gap = s[0][2] - shift - last;
    if (gap > 500) shift += gap - 500;
    const out = s.map(([x, y, ms]) => [x, y, ms - shift]);
    last = out.at(-1)![2];
    return out;
  });
  const speed = Math.max(1, last / 15000);
  return {
    timed: timed.map((s) => s.map(([x, y, ms]) => [x, y, ms / speed])),
    end: last / speed,
  };
}

export function HandReplay({ strokes }: { strokes: Stroke[] }) {
  const [width, setWidth] = useState(0),
    [now, setNow] = useState(0),
    [run, setRun] = useState(0);
  const { timed, end } = timeline(strokes);
  const height = Math.max(
    160,
    (Math.max(0, ...strokes.flat().map((p) => p[1])) + 0.06) * width,
  );
  useEffect(() => {
    let frame = 0,
      alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (!alive) return;
      if (still) return setNow(Infinity);
      const start = Date.now();
      const tick = () => {
        const t = Date.now() - start;
        setNow(t);
        if (t < end && alive) frame = requestAnimationFrame(tick);
      };
      tick();
    });
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [run, end]);
  return (
    <View style={{ gap: 8 }}>
      <View
        accessible
        accessibilityLabel="손글씨로 쓴 편지"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height }}
      >
        {width > 0 && (
          <Svg width={width} height={height}>
            {timed.map((s, i) => {
              const seen = s.filter((p) => p[2] <= now);
              return seen.length ? (
                <Path key={i} d={path(seen, width)} {...ink} />
              ) : null;
            })}
          </Svg>
        )}
      </View>
      {now >= end && end > 0 && (
        <View style={{ alignItems: "flex-end" }}>
          <Link
            title="쓰는 모습 다시 보기"
            disabled={false}
            onPress={() => setRun(run + 1)}
          />
        </View>
      )}
    </View>
  );
}
