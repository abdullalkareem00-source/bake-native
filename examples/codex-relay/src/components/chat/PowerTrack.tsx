import { useState } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from "@bake-native/react";

import { useTheme } from "@/hooks/use-theme";

import { POWER_THUMB_SIZE, powerProgressForIndex } from "./power-selector-geometry";

const SPARKLES = [
  { cls: "codex-sparkle-0", left: 12, size: 2, top: 8 },
  { cls: "codex-sparkle-1", left: 26, size: 2, top: 15 },
  { cls: "codex-sparkle-2", left: 44, size: 2.5, top: 7 },
  { cls: "codex-sparkle-3", left: 60, size: 2, top: 16 },
  { cls: "codex-sparkle-0", left: 74, size: 2.5, top: 8 },
  { cls: "codex-sparkle-2", left: 88, size: 2.5, top: 14 },
] as const;

export function PowerTrack({
  accessibilityValueLabel,
  onCommitIndex,
  onCrossIndex,
  selectedIndex,
  selectionCount,
}: {
  accessibilityValueLabel: string;
  onCommitIndex: (index: number) => void;
  onCrossIndex: (index: number) => void;
  selectedIndex: number;
  selectionCount: number;
}) {
  const theme = useTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const progress = powerProgressForIndex(selectedIndex, selectionCount);
  const isUltra = selectionCount > 1 && selectedIndex === selectionCount - 1;
  const thumbX = Math.round(progress * Math.max(trackWidth - POWER_THUMB_SIZE, 0));
  const fillPercent = `${Math.round(progress * 100)}%` as `${number}%`;

  function handleLayout(event: LayoutChangeEvent) {
    const nextWidth = Math.round(event.nativeEvent.layout.width);
    if (nextWidth > 0 && nextWidth !== trackWidth) {
      setTrackWidth(nextWidth);
    }
  }

  function selectIndex(index: number) {
    if (index !== selectedIndex) {
      onCrossIndex(index);
    }
    onCommitIndex(index);
  }

  return (
    <View
      accessible
      accessibilityHint="Select a Power level"
      accessibilityLabel="Power"
      accessibilityRole="adjustable"
      accessibilityValue={{
        max: selectionCount,
        min: 1,
        now: selectedIndex + 1,
        text: accessibilityValueLabel,
      }}
      onLayout={handleLayout}
      style={styles.gestureSurface}
    >
      <View
        className={isUltra ? "codex-power-halo-visible" : "codex-power-halo"}
        style={[styles.ultraHalo, { pointerEvents: "none" }]}
      />
      <View style={[styles.trackShell, { backgroundColor: theme.powerTrack }]}>
        <View
          className={isUltra ? "codex-power-fill-ultra" : "codex-power-fill"}
          style={[styles.fill, { width: fillPercent }]}
        />
        {isUltra
          ? SPARKLES.map((sparkle) => (
              <View
                key={`${sparkle.left}-${sparkle.top}`}
                className={sparkle.cls}
                style={[
                  styles.sparkle,
                  {
                    height: sparkle.size,
                    left: `${sparkle.left}%`,
                    top: sparkle.top,
                    width: sparkle.size,
                  },
                ]}
              />
            ))
          : null}
        <View style={[styles.stops, { pointerEvents: "none" }]}>
          {Array.from({ length: selectionCount }, (_, index) => (
            <View key={index} style={styles.stop} />
          ))}
        </View>
      </View>
      <View style={styles.hitTargets}>
        {Array.from({ length: selectionCount }, (_, index) => (
          <Pressable
            key={index}
            accessibilityLabel={`Power level ${index + 1} of ${selectionCount}`}
            accessibilityRole="button"
            onPress={() => selectIndex(index)}
            style={styles.hitSegment}
          />
        ))}
      </View>
      <View
        style={[
          styles.thumb,
          { pointerEvents: "none", transform: `translateX(${thumbX}px)` },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  gestureSurface: {
    height: 44,
    justifyContent: "center",
    position: "relative",
    width: "100%",
  },
  ultraHalo: {
    borderRadius: 15,
    height: 30,
    left: -2,
    position: "absolute",
    right: -2,
    top: 7,
  },
  trackShell: {
    borderRadius: 13,
    height: 26,
    left: 0,
    overflow: "hidden",
    position: "absolute",
    right: 0,
    top: 9,
  },
  fill: {
    bottom: 0,
    left: 0,
    position: "absolute",
    top: 0,
  },
  stops: {
    alignItems: "center",
    bottom: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    left: 0,
    paddingHorizontal: POWER_THUMB_SIZE / 2,
    position: "absolute",
    right: 0,
    top: 0,
  },
  stop: {
    backgroundColor: "rgba(255, 255, 255, 0.58)",
    borderRadius: 999,
    height: 4,
    width: 4,
  },
  hitTargets: {
    bottom: 0,
    flexDirection: "row",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
  },
  hitSegment: {
    flex: 1,
  },
  sparkle: {
    backgroundColor: "rgba(255, 255, 255, 0.94)",
    borderRadius: 999,
    position: "absolute",
  },
  thumb: {
    backgroundColor: "#FFFFFF",
    borderRadius: POWER_THUMB_SIZE / 2,
    height: POWER_THUMB_SIZE,
    left: 0,
    position: "absolute",
    shadowColor: "#000000",
    shadowOffset: { height: 1, width: 0 },
    shadowOpacity: 0.22,
    shadowRadius: 2,
    top: 7,
    width: POWER_THUMB_SIZE,
  },
});
