import React, { useEffect, useState } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import { makeLadder, traceLadder } from "./meals";
import { Text } from "./typography";
import { Button, color, Hint, radius, styles } from "./ui";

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
                <Line
                  key={i}
                  x1={x(lane)}
                  x2={x(lane + 1)}
                  y1={y(i + 1)}
                  y2={y(i + 1)}
                  stroke={color.muted}
                  strokeWidth={2}
                />
              ),
          )}
          {shown > 1 && (
            <Polyline
              points={path
                .slice(0, shown)
                .map((p) => x(p.lane) + "," + y(p.row))
                .join(" ")}
              stroke={color.green}
              strokeWidth={5}
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="none"
            />
          )}
          {last && (
            <Circle
              cx={x(last.lane)}
              cy={y(last.row)}
              r={6}
              fill={color.heart}
            />
          )}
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
