import { hasNative, NativeModuleRegistry, type NativeModule } from "@bake-native/react";
import type { ActivityResult } from "../../native/activity-result/ActivityResult.native";

interface BakeDialogsModule extends NativeModule {
  pickImages(maxCount: number, maxBytes: number): Promise<
    Array<{ bytes: Uint8Array<ArrayBuffer>; name: string; type: string; uri: string }>
  >;
}

type PickedImage = {
  assetId?: string;
  blob?: Blob;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  uri: string;
};

export async function pickImages(maxCount: number, maxBytes: number): Promise<PickedImage[]> {
  if (import.meta.env.BAKE_TARGET !== "web") {
    if (
      (import.meta.env.BAKE_TARGET === "mac" || import.meta.env.BAKE_TARGET === "windows") &&
      !hasNative("ActivityResult.pickMedia") &&
      hasNative("BakeDialogs.pickImages")
    ) {
      const bakeDialogs = NativeModuleRegistry.get<BakeDialogsModule>("BakeDialogs");
      if (bakeDialogs) {
        const files = await bakeDialogs.pickImages(maxCount, maxBytes);
        return files.map(({ bytes, name, type, uri }) => ({
          blob: new Blob([bytes], { type }),
          fileName: name,
          fileSize: bytes.byteLength,
          mimeType: type,
          uri,
        }));
      }
    }
    const result = await NativeModuleRegistry.getEnforcing<ActivityResult>("ActivityResult").pickMedia({
      kind: "images",
      multiple: maxCount > 1,
      selectionLimit: maxCount,
    });
    if (result.canceled) return [];
    return result.assets.slice(0, maxCount).map((asset) => ({
      fileName: asset.name,
      fileSize: asset.size,
      mimeType: asset.mimeType,
      uri: asset.uri,
    }));
  }
  if (typeof document === "undefined") return [];
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = maxCount > 1;
    input.onchange = () => {
      const files = Array.from(input.files ?? []).slice(0, maxCount);
      resolve(
        files.map((file, idx) => ({
          assetId: `web-${Date.now()}-${idx}`,
          blob: file,
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type || "image/jpeg",
          uri: URL.createObjectURL(file),
        })),
      );
    };
    input.click();
  });
}
