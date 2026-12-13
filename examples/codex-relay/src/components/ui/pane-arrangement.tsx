import type { ReactNode } from "react";
import { StyleSheet, View } from "@bake-native/react";

import type { PaneArrangementLayout } from "./pane-arrangement-layout";

export type { PaneArrangementLayout } from "./pane-arrangement-layout";

export function PaneArrangement({
  primary,
  secondary,
}: {
  primary: ReactNode;
  secondary: ReactNode;
  onLayoutChange: (layout: PaneArrangementLayout) => void;
}) {
  return (
    <View style={styles.fill}>
      <View style={styles.pane}>{secondary}</View>
      <View style={styles.pane}>{primary}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pane: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
});
