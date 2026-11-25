import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { SymbolView } from "expo-symbols";
import { rub, type Stroke } from "./strokes";
import { H, color, radius, styles } from "./ui";

// Points are in canvas widths so any screen size redraws the same shape;
// ms counts from the letter's first touch. See src/strokes.ts.
export type { Stroke };

const inks = { ink: color.ink, green: color.green, heart: color.heart };
// Pen sizes in points on a 360pt-wide canvas; they scale with the canvas.
const sizes = { 1: 2, 2: 3.5, 3: 6 };
const path = (s: number[][], w: number) =>
  s.length === 1
    ? `M${s[0][0] * w} ${s[0][1] * w}l0.1 0`
    : "M" + s.map(([x, y]) => `${x * w} ${y * w}`).join("L");
function Ink({
  stroke,
  points,
  scale,
}: {
  stroke: Stroke;
  points?: number[][];
  scale: number;
}) {
  return (
    <Path
      d={path(points ?? stroke.p, scale)}
      stroke={inks[stroke.c]}
      strokeWidth={(sizes[stroke.w] * scale) / 360}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  );
}
// Faint ruled lines, in canvas widths like the writing, so they line up in replays.
const RULE = 0.09;
function Rules({ scale, height }: { scale: number; height: number }) {
  const rows = Math.floor(height / (RULE * scale));
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        <Line
          key={i}
          x1={0}
          x2={scale}
          y1={(i + 1) * RULE * scale}
          y2={(i + 1) * RULE * scale}
          stroke={color.line}
          strokeWidth={1}
        />
      ))}
    </>
  );
}

// Eraser radius in canvas widths (about 12pt on a phone).
const ERASER = 0.035;
const tools = [
  ["pen", "펜", { ios: "pencil", android: "edit" }],
  ["eraser", "지우개", { ios: "eraser", android: "ink_eraser" }],
] as const;
const pad = StyleSheet.create({
  tool: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.paper,
  },
  on: { backgroundColor: color.green, borderColor: color.green },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 26, height: 26, borderRadius: 13 },
  // A ring around the chosen colour, so it reads without relying on hue.
  picked: {
    borderWidth: 3,
    borderColor: color.paper,
    outlineWidth: 2,
    outlineColor: color.ink,
  },
  sizeOn: { borderWidth: 2, borderColor: color.ink },
});

export function HandCanvas({
  strokes,
  onChange,
}: {
  strokes: Stroke[];
  onChange: (s: Stroke[]) => void;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 }),
    [live, setLive] = useState<Stroke | null>(null),
    [tool, setTool] = useState<"pen" | "eraser">("pen"),
    // Where the eraser is, in points, to draw its circle under the finger.
    [rubAt, setRubAt] = useState<{ x: number; y: number } | null>(null),
    [pen, setPen] = useState<Pick<Stroke, "c" | "w">>({ c: "ink", w: 2 });
  const width = size.width;
  // Refs so the responder, made once, always sees the latest values.
  const at = useRef({
    size,
    strokes,
    onChange,
    t0: 0,
    live: null as Stroke | null,
    tool,
    pen,
  });
  at.current.tool = tool;
  at.current.pen = pen;
  at.current.size = size;
  at.current.strokes = strokes;
  at.current.onChange = onChange;
  // A finger that slides past the edge keeps drawing along it, never outside.
  const point = (x: number, y: number): number[] => {
    const { width: w, height: h } = at.current.size;
    const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
    return [
      clamp(x, w) / (w || 1),
      clamp(y, h) / (w || 1),
      Date.now() - at.current.t0,
    ];
  };
  // The eraser cuts away only what it passes over.
  const erase = (x: number, y: number) => {
    const [px, py] = point(x, y);
    const { width: w, height: h } = at.current.size;
    setRubAt({
      x: Math.min(Math.max(x, 0), w),
      y: Math.min(Math.max(y, 0), h),
    });
    const prev = at.current.strokes,
      next = rub(prev, px, py, ERASER);
    if (next.length === prev.length && next.every((s, i) => s === prev[i]))
      return;
    at.current.strokes = next;
    at.current.onChange(next);
  };
  const finish = () => {
    setRubAt(null);
    if (at.current.live)
      at.current.onChange([...at.current.strokes, at.current.live]);
    at.current.live = null;
    setLive(null);
  };
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      // Keep the sheet from scrolling away while writing.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        if (at.current.tool === "eraser")
          return erase(e.nativeEvent.locationX, e.nativeEvent.locationY);
        const prev = at.current.strokes.at(-1)?.p.at(-1)?.[2];
        // Continue the clock after the last stroke, with a short pause.
        at.current.t0 = Date.now() - (prev === undefined ? 0 : prev + 400);
        at.current.live = {
          ...at.current.pen,
          p: [point(e.nativeEvent.locationX, e.nativeEvent.locationY)],
        };
        setLive(at.current.live);
      },
      onPanResponderMove: (e) => {
        if (at.current.tool === "eraser")
          return erase(e.nativeEvent.locationX, e.nativeEvent.locationY);
        if (!at.current.live) return;
        at.current.live = {
          ...at.current.live,
          p: [
            ...at.current.live.p,
            point(e.nativeEvent.locationX, e.nativeEvent.locationY),
          ],
        };
        setLive(at.current.live);
      },
      onPanResponderRelease: () => finish(),
      // If anything else takes the touch, keep what was drawn so far.
      onPanResponderTerminate: () => finish(),
    }),
  ).current;
  return (
    <View style={{ flex: 1, gap: 10 }}>
      <View
        accessible
        accessibilityLabel="손글씨 쓰는 칸"
        accessibilityHint="손가락으로 편지를 써 주세요."
        onLayout={(e) => setSize(e.nativeEvent.layout)}
        style={{ flex: 1 }}
        {...responder.panHandlers}
      >
        {width > 0 && (
          <Svg width={width} height={size.height} pointerEvents="none">
            <Rules scale={width} height={size.height} />
            {[...strokes, ...(live ? [live] : [])].map((s, i) => (
              <Ink key={i} stroke={s} scale={width} />
            ))}
            {rubAt && (
              <Circle
                cx={rubAt.x}
                cy={rubAt.y}
                r={ERASER * width}
                fill={color.paper}
                fillOpacity={0.6}
                stroke={color.muted}
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            )}
          </Svg>
        )}
        <Text
          pointerEvents="none"
          style={[
            styles.bold,
            { position: "absolute", top: 8, left: 0, color: color.green },
          ]}
        >
          {tool === "eraser"
            ? "지우개로 지우는 중. 지울 곳을 문질러 주세요."
            : "펜으로 쓰는 중. 손가락으로 써 주세요."}
        </Text>
      </View>
      <View style={[styles.row, { gap: 18 }]}>
        {tools.map(([key, label, icon]) => {
          const on = tool === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={label}
              onPress={() => setTool(key)}
              style={[pad.tool, on && pad.on]}
            >
              <SymbolView
                name={icon}
                size={18}
                tintColor={on ? color.paper : color.ink}
              />
              <Text style={[styles.bold, on && { color: color.paper }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
        <View style={{ flex: 1 }} />
        <Link
          title="되돌리기"
          disabled={!strokes.length}
          onPress={() => onChange(strokes.slice(0, -1))}
        />
        <Link
          title="모두 지우기"
          disabled={!strokes.length}
          onPress={() => onChange([])}
        />
      </View>
      {tool === "pen" && (
        <View style={[styles.row, { justifyContent: "flex-start", gap: 4 }]}>
          {(Object.keys(inks) as Stroke["c"][]).map((c) => (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityLabel={
                { ink: "먹색", green: "초록", heart: "분홍" }[c]
              }
              accessibilityState={{ checked: pen.c === c }}
              onPress={() => setPen({ ...pen, c })}
              style={pad.swatch}
            >
              <View
                style={[
                  pad.dot,
                  { backgroundColor: inks[c] },
                  pen.c === c && pad.picked,
                ]}
              />
            </Pressable>
          ))}
          <View style={{ width: 16 }} />
          {([1, 2, 3] as const).map((w) => (
            <Pressable
              key={w}
              accessibilityRole="radio"
              accessibilityLabel={["가는 펜", "보통 펜", "굵은 펜"][w - 1]}
              accessibilityState={{ checked: pen.w === w }}
              onPress={() => setPen({ ...pen, w })}
              style={[pad.swatch, pen.w === w && pad.sizeOn]}
            >
              <View
                style={{
                  width: 4 + w * 5,
                  height: 4 + w * 5,
                  borderRadius: 10,
                  backgroundColor: inks[pen.c],
                }}
              />
            </Pressable>
          ))}
        </View>
      )}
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
  const timed = strokes.map(({ p }) => {
    const gap = p[0][2] - shift - last;
    if (gap > 500) shift += gap - 500;
    const out = p.map(([x, y, ms]) => [x, y, ms - shift]);
    last = out.at(-1)![2];
    return out;
  });
  const speed = Math.max(1, last / 15000);
  return {
    timed: timed.map((p) => p.map(([x, y, ms]) => [x, y, ms / speed])),
    end: last / speed,
  };
}

export function HandReplay({
  strokes,
  still = false,
  fit,
  onEnlarge,
}: {
  strokes: Stroke[];
  // Show the finished letter at once (a preview while composing).
  still?: boolean;
  // Shrink the whole writing into this height (a small sheet).
  fit?: number;
  // Offers "크게 보기" when given.
  onEnlarge?: () => void;
}) {
  const [width, setWidth] = useState(0),
    [now, setNow] = useState(0),
    [run, setRun] = useState(0),
    [fast, setFast] = useState(false);
  const { timed, end } = timeline(strokes);
  const tall =
    Math.max(0, ...strokes.flatMap((s) => s.p.map((p) => p[1]))) + 0.06;
  // Canvas widths become points: the full width, or smaller to fit `fit`.
  const scale = fit ? Math.min(width, fit / tall) : width;
  const height = fit ?? Math.max(160, tall * width);
  useEffect(() => {
    let frame = 0,
      alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((shown) => {
      if (!alive) return;
      if (still || shown) return setNow(Infinity);
      const start = Date.now();
      const tick = () => {
        const t = (Date.now() - start) * (fast ? 2 : 1);
        setNow(t);
        if (t < end && alive) frame = requestAnimationFrame(tick);
      };
      tick();
    });
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [run, end, still, fast]);
  return (
    <View style={{ gap: 8 }}>
      <Pressable
        accessibilityRole={still ? "image" : "button"}
        accessibilityLabel="손글씨로 쓴 편지"
        accessibilityHint={
          still ? undefined : "누르면 바로 완성된 모습을 보여 줘요."
        }
        disabled={still}
        // Tapping skips to the finished letter.
        onPress={() => setNow(Infinity)}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ height }}
      >
        {width > 0 && (
          <Svg width={width} height={height} pointerEvents="none">
            <Rules scale={scale} height={height} />
            {timed.map((p, i) => {
              const seen = p.filter((q) => q[2] <= now);
              return seen.length ? (
                <Ink key={i} stroke={strokes[i]} points={seen} scale={scale} />
              ) : null;
            })}
          </Svg>
        )}
      </Pressable>
      {!still && end > 0 && (
        <View style={[styles.row, { gap: 14 }]}>
          <Link
            title={fast ? "보통 속도로" : "2배 빠르게"}
            disabled={false}
            onPress={() => setFast(!fast)}
          />
          <View style={{ flex: 1 }} />
          {onEnlarge && (
            <Link title="크게 보기" disabled={false} onPress={onEnlarge} />
          )}
          <Link
            title="다시 보기"
            disabled={false}
            onPress={() => setRun(run + 1)}
          />
        </View>
      )}
    </View>
  );
}

// Writing gets the whole screen: no sheet to scroll or pull down under the pen.
export function HandPad({
  strokes,
  onChange,
  close,
}: {
  strokes: Stroke[];
  onChange: (s: Stroke[]) => void;
  close: () => void;
}) {
  // A full-screen modal sits under the status bar, so pad by the real insets.
  const inset = useSafeAreaInsets();
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={close}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: color.cream,
          paddingHorizontal: 20,
          paddingTop: inset.top + 8,
          paddingBottom: inset.bottom + 8,
          gap: 12,
        }}
      >
        <View style={styles.row}>
          <H>손글씨로 쓰기</H>
          <Pressable accessibilityRole="button" onPress={close} hitSlop={8}>
            <Text
              style={{
                color: color.green,
                fontSize: 17,
                fontWeight: "600",
                padding: 10,
              }}
            >
              다 썼어요
            </Text>
          </Pressable>
        </View>
        <HandCanvas strokes={strokes} onChange={onChange} />
      </View>
    </Modal>
  );
}

// A received handwritten letter on the whole screen, replayed at full width.
export function HandView({
  strokes,
  close,
}: {
  strokes: Stroke[];
  close: () => void;
}) {
  const inset = useSafeAreaInsets();
  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={close}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: color.cream,
          paddingTop: inset.top + 8,
          paddingBottom: inset.bottom,
        }}
      >
        <View style={[styles.row, { paddingHorizontal: 20 }]}>
          <H>손글씨 편지</H>
          <Pressable accessibilityRole="button" onPress={close} hitSlop={8}>
            <Text style={{ color: color.green, fontSize: 17, padding: 10 }}>
              닫기
            </Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 20 }}>
          <HandReplay strokes={strokes} />
        </ScrollView>
      </View>
    </Modal>
  );
}
