import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "./typography";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, G, Line, Path } from "react-native-svg";
import { SymbolView } from "expo-symbols";
import { rub, type Paper, type Stroke } from "./strokes";
import { Choices } from "./letter-lock";
import { H, color, radius, styles } from "./ui";

// Points are in canvas widths so any screen size redraws the same shape;
// ms counts from the letter's first touch. See src/strokes.ts.
export type { Paper, Stroke };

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
// Lowest point of the writing, in canvas widths (reduce: no huge spread).
const bottom = (strokes: Stroke[]) =>
  strokes.reduce((m, s) => s.p.reduce((n, q) => Math.max(n, q[1]), m), 0);
// Finished strokes redraw only when they change, not on every finger move.
const Written = memo(function Written({
  strokes,
  scale,
}: {
  strokes: Stroke[];
  scale: number;
}) {
  return (
    <>
      {strokes.map((s, i) => (
        <Ink key={i} stroke={s} scale={scale} />
      ))}
    </>
  );
});
// Paper patterns in canvas widths like the writing, so replays line up.
// Wide enough to write between with a finger or a pencil.
const RULE = 0.15;
// A letter can run on for this many screens of paper.
const MAX_PAGES = 8;
export const papers = [
  ["plain", "무지"],
  ["lined", "줄"],
  ["grid", "모눈"],
  ["dots", "점"],
] as const;
// Soft pea-green rules inset from the edges, like a sheet of stationery;
// lined paper also gets a faint coral margin.
const Pattern = memo(function Pattern({
  paper,
  scale,
  height,
  page,
}: {
  paper: Paper;
  scale: number;
  height: number;
  // Page height while writing: the rule on a page edge is left out so every
  // page starts and ends alike.
  page?: number;
}) {
  if (paper === "plain") return null;
  // Whole cells only, centred, so both sides keep the same margin.
  const step = RULE * scale,
    across = Math.floor((scale * 0.92) / step),
    left = (scale - across * step) / 2,
    right = left + across * step;
  const rows = Array.from(
    { length: Math.floor(height / step) },
    (_, i) => (i + 1) * step,
  ).filter((y) => !page || Math.abs(y / page - Math.round(y / page)) > 1e-6);
  const cols = Array.from({ length: across + 1 }, (_, i) => left + i * step);
  // Vertical lines run from the first to the last rule of each page.
  const spans = page
    ? Array.from({ length: Math.round(height / page) }, (_, k) => [
        k * page + step,
        (k + 1) * page - step,
      ])
    : [[rows[0] ?? 0, rows.at(-1) ?? 0]];
  const line = {
    stroke: color.flap,
    strokeWidth: 1.2,
    strokeLinecap: "round",
  } as const;
  if (paper === "dots")
    return (
      <>
        {rows.flatMap((y) =>
          cols.map((x) => (
            <Circle key={`${x},${y}`} cx={x} cy={y} r={2} fill={color.flap} />
          )),
        )}
      </>
    );
  return (
    <>
      {rows.map((y) => (
        <Line key={"r" + y} x1={left} x2={right} y1={y} y2={y} {...line} />
      ))}
      {spans.map(([top, end]) =>
        paper === "grid" ? (
          cols.map((x) => (
            <Line
              key={`c${x},${top}`}
              x1={x}
              x2={x}
              y1={top}
              y2={end}
              {...line}
              strokeOpacity={0.7}
            />
          ))
        ) : (
          <Line
            key={"m" + top}
            x1={left + step * 0.6}
            x2={left + step * 0.6}
            y1={top}
            y2={end}
            stroke={color.heart}
            strokeOpacity={0.35}
            strokeWidth={1.2}
          />
        ),
      )}
    </>
  );
});
// Eraser radius in canvas widths (about 12pt on a phone).
const ERASER = 0.035;
const tools = [
  ["pen", "펜", { ios: "pencil", android: "edit" }],
  ["eraser", "지우개", { ios: "eraser", android: "ink_eraser" }],
] as const;
const pad = StyleSheet.create({
  tools: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  group: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
  },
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
  paper,
}: {
  strokes: Stroke[];
  onChange: (s: Stroke[]) => void;
  paper: Paper;
}) {
  // The space available; a page is trimmed to whole rules within it.
  const [box, setBox] = useState({ width: 0, height: 0 }),
    [live, setLive] = useState<Stroke | null>(null),
    [tool, setTool] = useState<"pen" | "eraser">("pen"),
    // Where the eraser is, in points, to draw its circle under the finger.
    [rubAt, setRubAt] = useState<{ x: number; y: number } | null>(null),
    [pen, setPen] = useState<Pick<Stroke, "c" | "w">>({ c: "ink", w: 2 }),
    // Which screen of the paper is showing; the paper runs on downwards.
    [page, setPage] = useState(0),
    // Pages made with "새 장 만들기", kept even while still blank.
    [made, setMade] = useState(1);
  // Every page is a whole number of rules tall, so the lines sit in the same
  // place on each page instead of creeping up.
  const rule = RULE * box.width;
  const size = {
    width: box.width,
    height: rule ? Math.max(rule, Math.floor(box.height / rule) * rule) : 0,
  };
  const width = size.width;
  // Pages already written on, plus the one showing.
  const used = useMemo(() => bottom(strokes), [strokes]);
  const pages = Math.max(
    made,
    page + 1,
    size.height ? Math.floor((used * width) / size.height) + 1 : 1,
  );
  // Refs so the responder, made once, always sees the latest values.
  const at = useRef({
    size,
    strokes,
    onChange,
    t0: 0,
    live: null as Stroke | null,
    tool,
    pen,
    page,
  });
  at.current.page = page;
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
      (clamp(y, h) + at.current.page * h) / (w || 1),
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
      <View style={{ flex: 1 }} onLayout={(e) => setBox(e.nativeEvent.layout)}>
        <View
          accessible
          accessibilityLabel="손글씨 쓰는 칸"
          accessibilityHint="손가락으로 편지를 써 주세요."
          style={{ height: size.height }}
          {...responder.panHandlers}
        >
          {width > 0 && (
            <Svg width={width} height={size.height} pointerEvents="none">
              <G y={-page * size.height}>
                <Pattern
                  paper={paper}
                  scale={width}
                  height={(page + 1) * size.height}
                  page={size.height}
                />
                <Written strokes={strokes} scale={width} />
                {live && <Ink stroke={live} scale={width} />}
              </G>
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
        </View>
      </View>
      {/* Equal side slots keep the page count centred whatever the buttons say. */}
      <View style={styles.row}>
        <View style={{ flex: 1, alignItems: "flex-start" }}>
          <Link
            title="이전 장"
            disabled={page === 0}
            onPress={() => setPage(page - 1)}
          />
        </View>
        <Text style={styles.hint}>
          {page + 1} / {pages}장
        </Text>
        <View style={{ flex: 1, alignItems: "flex-end" }}>
          <Link
            title={
              page + 1 < pages
                ? "다음 장"
                : page + 1 >= MAX_PAGES
                  ? "마지막 장"
                  : "새 장 만들기"
            }
            disabled={page + 1 >= MAX_PAGES}
            onPress={() => {
              setMade(Math.max(made, page + 2));
              setPage(page + 1);
            }}
          />
        </View>
      </View>
      <View style={pad.tools}>
        <View style={pad.group}>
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
        </View>
        <View style={pad.group}>
          <Link
            title="되돌리기"
            disabled={!strokes.length}
            onPress={() => onChange(strokes.slice(0, -1))}
          />
          <Link
            title="모두 지우기"
            disabled={!strokes.length}
            onPress={() =>
              Alert.alert(
                "모두 지울까요?",
                "이 편지에 쓴 손글씨가 모두 사라져요.",
                [
                  { text: "취소", style: "cancel" },
                  {
                    text: "모두 지우기",
                    style: "destructive",
                    onPress: () => onChange([]),
                  },
                ],
              )
            }
          />
        </View>
      </View>
      {/* Always shown so the buttons never move; picking a pen ends erasing. */}
      {
        <View style={[styles.row, { justifyContent: "flex-start", gap: 4 }]}>
          {(Object.keys(inks) as Stroke["c"][]).map((c) => (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityLabel={
                { ink: "먹색", green: "초록", heart: "분홍" }[c]
              }
              accessibilityState={{ checked: pen.c === c }}
              onPress={() => {
                setPen({ ...pen, c });
                setTool("pen");
              }}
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
              onPress={() => {
                setPen({ ...pen, w });
                setTool("pen");
              }}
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
      }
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
  paper = "plain",
}: {
  strokes: Stroke[];
  paper?: Paper;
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
  const { timed, end } = useMemo(() => timeline(strokes), [strokes]);
  const tall = useMemo(() => bottom(strokes), [strokes]) + 0.06;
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
            <Pattern paper={paper} scale={scale} height={height} />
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
  paper,
  onPaper,
  close,
}: {
  strokes: Stroke[];
  onChange: (s: Stroke[]) => void;
  paper: Paper;
  onPaper: (p: Paper) => void;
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
        <Choices value={paper} options={papers} onChange={onPaper} />
        <HandCanvas strokes={strokes} onChange={onChange} paper={paper} />
      </View>
    </Modal>
  );
}

// A received handwritten letter on the whole screen, replayed at full width.
export function HandView({
  strokes,
  paper,
  close,
}: {
  strokes: Stroke[];
  paper: Paper;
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
          <HandReplay strokes={strokes} paper={paper} />
        </ScrollView>
      </View>
    </Modal>
  );
}
