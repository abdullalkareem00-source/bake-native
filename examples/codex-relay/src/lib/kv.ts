import { NativeModuleRegistry, type NativeModule } from "@bake-native/react";
import type { KvStorage } from "../../native/kv-storage/KvStorage.native";

export interface KvStore {
  readonly id: string;
  getString(key: string): string | undefined;
  getBoolean(key: string): boolean | undefined;
  getNumber(key: string): number | undefined;
  set(key: string, value: string | boolean | number): void;
  remove(key: string): void;
  delete(key: string): void;
  contains(key: string): boolean;
  getAllKeys(): string[];
  clearAll(): void;
}

interface SyncStorageNative extends NativeModule {
  getItemSync?: (k: string) => unknown;
  removeItemSync?: (k: string) => void;
  setItemSync?: (k: string, v: string) => void;
}

const memoryStores = new Map<string, Map<string, string>>();

function isBakePreview(): boolean {
  return (globalThis as Record<string, unknown>).__bakeBakePreview === true;
}

function getMemoryStore(id: string): Map<string, string> {
  let map = memoryStores.get(id);
  if (!map) {
    map = new Map<string, string>();
    memoryStores.set(id, map);
  }
  return map;
}

function readRaw(id: string, key: string): string | undefined {
  if (isBakePreview()) {
    return getMemoryStore(id).get(key);
  }
  const kvStorage = NativeModuleRegistry.get<KvStorage>("KvStorage");
  if (kvStorage) {
    try {
      const value = kvStorage.getString(key, { id });
      return value ?? undefined;
    } catch {
      // fall through
    }
  }
  const storage = NativeModuleRegistry.get<SyncStorageNative>("Storage");
  if (storage) {
    try {
      const value = storage.getItemSync?.(`${id}:${key}`);
      return typeof value === "string" ? value : undefined;
    } catch {
      // fall through
    }
  }
  if (import.meta.env.BAKE_TARGET === "web" && typeof globalThis.localStorage !== "undefined") {
    try {
      const value = globalThis.localStorage.getItem(`bake:kv:${id}:${key}`);
      return value ?? undefined;
    } catch {
      // fall through
    }
  }
  return getMemoryStore(id).get(key);
}

function writeRaw(id: string, key: string, value: string): void {
  getMemoryStore(id).set(key, value);
  if (isBakePreview()) {
    return;
  }
  const kvStorage = NativeModuleRegistry.get<KvStorage>("KvStorage");
  if (kvStorage) {
    try {
      kvStorage.set(key, value, { id });
      return;
    } catch {
      // fall through
    }
  }
  const storage = NativeModuleRegistry.get<SyncStorageNative>("Storage");
  if (storage) {
    try {
      storage.setItemSync?.(`${id}:${key}`, value);
      return;
    } catch {
      // fall through
    }
  }
  if (import.meta.env.BAKE_TARGET === "web" && typeof globalThis.localStorage !== "undefined") {
    try {
      globalThis.localStorage.setItem(`bake:kv:${id}:${key}`, value);
    } catch {
      // ignore quota errors
    }
  }
}

function removeRaw(id: string, key: string): void {
  getMemoryStore(id).delete(key);
  if (isBakePreview()) {
    return;
  }
  const kvStorage = NativeModuleRegistry.get<KvStorage>("KvStorage");
  if (kvStorage) {
    try {
      kvStorage.delete(key, { id });
      return;
    } catch {
      // fall through
    }
  }
  const storage = NativeModuleRegistry.get<SyncStorageNative>("Storage");
  if (storage) {
    try {
      storage.removeItemSync?.(`${id}:${key}`);
      return;
    } catch {
      // fall through
    }
  }
  if (import.meta.env.BAKE_TARGET === "web" && typeof globalThis.localStorage !== "undefined") {
    try {
      globalThis.localStorage.removeItem(`bake:kv:${id}:${key}`);
    } catch {
      // ignore
    }
  }
}

export function createKvStore(config: { id?: string } = {}): KvStore {
  const id = config.id ?? "default";
  return {
    id,
    getString(key: string) {
      return readRaw(id, key);
    },
    getBoolean(key: string) {
      const raw = readRaw(id, key);
      if (raw === "true" || raw === "1") return true;
      if (raw === "false" || raw === "0") return false;
      return undefined;
    },
    getNumber(key: string) {
      const raw = readRaw(id, key);
      if (raw === undefined) return undefined;
      const num = Number(raw);
      return Number.isFinite(num) ? num : undefined;
    },
    set(key: string, value: string | boolean | number) {
      writeRaw(id, key, String(value));
    },
    remove(key: string) {
      removeRaw(id, key);
    },
    delete(key: string) {
      removeRaw(id, key);
    },
    contains(key: string) {
      return readRaw(id, key) !== undefined;
    },
    getAllKeys() {
      const kvStorage = !isBakePreview() ? NativeModuleRegistry.get<KvStorage>("KvStorage") : null;
      if (kvStorage) {
        try {
          return kvStorage.getAllKeys({ id });
        } catch {
          // fall through
        }
      }
      return Array.from(getMemoryStore(id).keys());
    },
    clearAll() {
      getMemoryStore(id).clear();
      const kvStorage = !isBakePreview() ? NativeModuleRegistry.get<KvStorage>("KvStorage") : null;
      if (kvStorage) {
        try {
          kvStorage.clearAll({ id });
        } catch {
          // ignore
        }
      }
    },
  };
}
