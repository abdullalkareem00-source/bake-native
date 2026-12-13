import { router, useLocalSearchParams, useSafeAreaInsets } from "@/lib/app-router";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useState } from "react";
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from "@bake-native/react";

import { ThemedText } from "@/components/themed-text";
import { Icon } from "@/components/ui/icon";
import { Colors, Fonts, Spacing } from "@/constants/theme";

const MIN_SCALE = 1;
const MAX_SCALE = 4;

export default function ImageViewerScreen() {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const params = useLocalSearchParams<{ title?: string; uri?: string }>();
  const uri = normalizedParam(params.uri);
  const title = normalizedParam(params.title) ?? "Image";
  const [scale, setScale] = useState(1);

  const resetZoom = useCallback(() => {
    setScale(1);
  }, []);

  const zoomIn = useCallback(() => {
    setScale((current) => Math.min(MAX_SCALE, Math.round((current + 0.5) * 10) / 10));
  }, []);

  const zoomOut = useCallback(() => {
    setScale((current) => Math.max(MIN_SCALE, Math.round((current - 0.5) * 10) / 10));
  }, []);

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + Spacing.two }]}>
        <Pressable
          accessibilityLabel="Close image viewer"
          accessibilityRole="button"
          onPress={() => router.back()}
          style={styles.headerButton}
        >
          <Icon name="x" size={21} tintColor={Colors.dark.text} />
        </Pressable>
        <ThemedText numberOfLines={1} style={styles.title}>
          {title}
        </ThemedText>
        <Pressable
          accessibilityLabel="Zoom out"
          accessibilityRole="button"
          onPress={zoomOut}
          style={styles.headerButton}
        >
          <ZoomOut color={Colors.dark.text} size={18} strokeWidth={2} />
        </Pressable>
        <Pressable
          accessibilityLabel="Zoom in"
          accessibilityRole="button"
          onPress={zoomIn}
          style={styles.headerButton}
        >
          <ZoomIn color={Colors.dark.text} size={18} strokeWidth={2} />
        </Pressable>
        <Pressable
          accessibilityLabel="Reset image zoom"
          accessibilityRole="button"
          onPress={resetZoom}
          style={styles.headerButton}
        >
          <RotateCcw color={Colors.dark.text} size={19} strokeWidth={2} />
        </Pressable>
      </View>
      <View style={styles.stage}>
        {uri ? (
          <View
            style={[
              styles.imageFrame,
              scale !== 1 ? { transform: `scale(${scale})` } : undefined,
            ]}
          >
            <Image
              resizeMode="contain"
              source={{ uri }}
              style={[styles.image, { height, width }]}
            />
          </View>
        ) : (
          <View style={styles.empty}>
            <ThemedText style={styles.emptyTitle}>Image unavailable</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.emptyText}>
              This attachment could not be opened.
            </ThemedText>
          </View>
        )}
      </View>
    </View>
  );
}

function normalizedParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: "#050505",
    flex: 1,
  },
  header: {
    alignItems: "center",
    backgroundColor: "rgba(5, 5, 5, 0.72)",
    flexDirection: "row",
    gap: Spacing.two,
    left: 0,
    paddingBottom: Spacing.two,
    paddingHorizontal: Spacing.three,
    position: "absolute",
    right: 0,
    top: 0,
    zIndex: 2,
  },
  headerButton: {
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 20,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  title: {
    color: Colors.dark.text,
    flex: 1,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
  },
  stage: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    overflow: "hidden",
  },
  imageFrame: {
    alignItems: "center",
    justifyContent: "center",
  },
  image: {
    backgroundColor: "#050505",
  },
  empty: {
    alignItems: "center",
    gap: Spacing.one,
    paddingHorizontal: Spacing.four,
  },
  emptyTitle: {
    color: Colors.dark.text,
    fontFamily: Fonts.sansSemiBold,
    fontSize: 16,
    lineHeight: 22,
  },
  emptyText: {
    maxWidth: 280,
    textAlign: "center",
  },
});
