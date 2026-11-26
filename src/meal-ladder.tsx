import React, { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Text as SvgText,
} from "react-native-svg";
import { makeLadder, traceLadder } from "./meals";
import { Text } from "./typography";
import { Button, color, Hint, radius, styles } from "./ui";

// Most rungs are straight; now and then one waves or slopes up or down.
// A slope moves its two ends within the rung's own row, so rungs never cross
// and the order of rungs down each lane (what traceLadder uses) stays the same.
type Shape = { tilt: number; wave: boolean };
function pickShape(): Shape {
  const r = Math.random();
  if (r < 0.55) return { tilt: 0, wave: false };
  if (r < 0.75) return { tilt: 0, wave: true };
  return { tilt: r < 0.875 ? 0.35 : -0.35, wave: false };
}
// One rung segment from (x1, y1) to (x2, y2); either direction follows one curve.
const WAVE = 6;
function segment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  wavy: boolean,
) {
  if (!wavy) return `L${x2} ${y2}`;
  const left = Math.min(x1, x2),
    third = Math.abs(x2 - x1) / 3;
  const a = `${left + third} ${y1 - WAVE}`,
    b = `${left + 2 * third} ${y1 + WAVE}`;
  return x1 < x2 ? `C${a} ${b} ${x2} ${y2}` : `C${b} ${a} ${x2} ${y2}`;
}

// A little bunny face that rides down the chosen path.
function Bunny({ x, y }: { x: number; y: number }) {
  const line = { stroke: color.ink, strokeWidth: 1.2, fill: color.paper };
  return (
    <G x={x} y={y}>
      <Ellipse cx={-3.5} cy={-9} rx={2.5} ry={6} {...line} />
      <Ellipse cx={3.5} cy={-9} rx={2.5} ry={6} {...line} />
      <Circle r={7} {...line} />
      <Circle cx={-2.5} cy={-1} r={1} fill={color.ink} />
      <Circle cx={2.5} cy={-1} r={1} fill={color.ink} />
      <Circle cx={-4} cy={2.5} r={1.6} fill={color.heart} opacity={0.6} />
      <Circle cx={4} cy={2.5} r={1.6} fill={color.heart} opacity={0.6} />
    </G>
  );
}

export function MealLadder({ options }: { options: string[] }) {
  const [board, setBoard] = useState(() => makeLadder(options));
  const [path, setPath] = useState<ReturnType<typeof traceLadder>>([]);
  const [shown, setShown] = useState(0);
  const drawing = path.length > 0 && shown < path.length;
  const winner =
    path.length && !drawing ? board.exits[path[path.length - 1].lane] : null;
  useEffect(() => {
    if (!path.length) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let step = 1;
    function advance() {
      if (!active) return;
      setShown(step);
      if (step === path.length) {
        AccessibilityInfo.announceForAccessibility(
          "오늘의 메뉴는 " + board.exits[path[path.length - 1].lane],
        );
      } else {
        step++;
        timer = setTimeout(advance, 95);
      }
    }
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((reduced) => {
        if (reduced) step = path.length;
        advance();
      });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [path, board]);

  const x = (lane: number) => 20 + (lane * 280) / (options.length - 1);
  const step = 144 / (board.rungs.length + 1);
  const y = (row: number) => 30 + row * step;
  const shapes = useMemo(() => board.rungs.map(pickShape), [board]);
  // Height where a lane meets the rung of this row (a sloped rung's end).
  const yAt = (lane: number, row: number) => {
    const left = board.rungs[row - 1];
    if (left == null || (lane !== left && lane !== left + 1)) return y(row);
    return y(row) + (lane === left ? -1 : 1) * shapes[row - 1].tilt * step;
  };
  const crossings = board.rungs.filter((lane) => lane !== null).length;
  const last = shown > 0 ? path[shown - 1] : undefined;
  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.bold}>어디서 출발할까요?</Text>
      <View style={s.starts}>
        {options.map((name, i) => (
          <Pressable
            key={name}
            disabled={drawing}
            accessibilityRole="button"
            accessibilityLabel={i + 1 + "번에서 출발"}
            accessibilityState={{
              disabled: drawing,
              selected: path[0]?.lane === i,
            }}
            style={[s.choice, path[0]?.lane === i && s.picked]}
            onPress={() => {
              setShown(0);
              setPath(traceLadder(board.rungs, i));
            }}
          >
            <Text
              style={[
                styles.bold,
                path[0]?.lane === i && { color: color.paper },
              ]}
            >
              {i + 1}
            </Text>
          </Pressable>
        ))}
      </View>
      <View
        accessible
        accessibilityLabel={
          drawing
            ? "사다리를 내려가는 중"
            : `가로줄 ${crossings}개의 메뉴 사다리`
        }
        style={s.board}
      >
        <Svg width="100%" height="100%" viewBox="0 0 320 192">
          {options.map((name, i) => (
            <React.Fragment key={name}>
              <SvgText
                x={x(i)}
                y={19}
                fontSize={14}
                fontWeight="600"
                fill={color.ink}
                textAnchor="middle"
              >
                {i + 1}
              </SvgText>
              <Line
                x1={x(i)}
                x2={x(i)}
                y1={y(0)}
                y2={y(board.rungs.length + 1)}
                stroke={color.muted}
                strokeWidth={2}
              />
              <Circle
                cx={x(i)}
                cy={y(board.rungs.length + 1)}
                r={4}
                fill={color.muted}
              />
            </React.Fragment>
          ))}
          {board.rungs.map(
            (lane, i) =>
              lane !== null && (
                <Path
                  key={i}
                  d={
                    `M${x(lane)} ${yAt(lane, i + 1)}` +
                    segment(
                      x(lane),
                      yAt(lane, i + 1),
                      x(lane + 1),
                      yAt(lane + 1, i + 1),
                      shapes[i].wave,
                    )
                  }
                  stroke={color.muted}
                  strokeWidth={2}
                  fill="none"
                />
              ),
          )}
          {shown > 1 && (
            <Path
              d={path
                .slice(0, shown)
                .map((p, i, all) =>
                  i === 0
                    ? `M${x(p.lane)} ${yAt(p.lane, p.row)}`
                    : p.row === all[i - 1].row
                      ? segment(
                          x(all[i - 1].lane),
                          yAt(all[i - 1].lane, p.row),
                          x(p.lane),
                          yAt(p.lane, p.row),
                          shapes[p.row - 1].wave,
                        )
                      : `L${x(p.lane)} ${yAt(p.lane, p.row)}`,
                )
                .join(" ")}
              stroke={color.green}
              strokeWidth={5}
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="none"
            />
          )}
          {last && <Bunny x={x(last.lane)} y={yAt(last.lane, last.row)} />}
        </Svg>
      </View>
      {winner && (
        <View style={{ alignItems: "center" }}>
          <Hint>{path[0].lane + 1}번에서 도착한 메뉴</Hint>
          <Text style={styles.heading}>{winner}</Text>
        </View>
      )}
      <Button
        secondary
        title="사다리 다시 섞기"
        disabled={drawing}
        onPress={() => {
          setPath([]);
          setShown(0);
          setBoard(makeLadder(options, board.rungs));
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  starts: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  choice: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: radius.control,
    borderColor: color.line,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  picked: { backgroundColor: color.green, borderColor: color.green },
  board: {
    width: "100%",
    aspectRatio: 320 / 192,
    backgroundColor: color.cream,
    borderRadius: radius.card,
  },
});
