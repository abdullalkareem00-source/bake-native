import { Platform } from "@bake-native/react";
import { Haptics } from "../../native/haptics/Haptics.native";

function runHaptic(fn: () => void) {
  if (Platform.OS === "web") {
    return;
  }
  try {
    fn();
  } catch {
    // ignore on devices without haptic engine
  }
}

export function hapticSelection() {
  runHaptic(() => Haptics.selection());
}

export function hapticLightImpact() {
  runHaptic(() => Haptics.impact("light"));
}

export function hapticMediumImpact() {
  runHaptic(() => Haptics.impact("medium"));
}

export function hapticSuccess() {
  runHaptic(() => Haptics.notification("success"));
}

export function hapticWarning() {
  runHaptic(() => Haptics.notification("warning"));
}
