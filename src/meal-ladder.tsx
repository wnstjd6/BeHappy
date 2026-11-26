import React, { useEffect, useState } from "react";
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

// A rung bends like a small wave; travelling it either way follows one curve.
const WAVE = 6;
function wave(from: number, to: number, y: number) {
  const left = Math.min(from, to),
    third = Math.abs(to - from) / 3;
  const a = `${left + third} ${y - WAVE}`,
    b = `${left + 2 * third} ${y + WAVE}`;
  return from < to ? `C${a} ${b} ${to} ${y}` : `C${b} ${a} ${to} ${y}`;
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
  const y = (row: number) => 30 + (row * 144) / (board.rungs.length + 1);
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
                    `M${x(lane)} ${y(i + 1)}` +
                    wave(x(lane), x(lane + 1), y(i + 1))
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
                    ? `M${x(p.lane)} ${y(p.row)}`
                    : p.row === all[i - 1].row
                      ? wave(x(all[i - 1].lane), x(p.lane), y(p.row))
                      : `L${x(p.lane)} ${y(p.row)}`,
                )
                .join(" ")}
              stroke={color.green}
              strokeWidth={5}
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="none"
            />
          )}
          {last && <Bunny x={x(last.lane)} y={y(last.row)} />}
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
