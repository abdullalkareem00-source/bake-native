export const hotUpdaterBaseUrl: string | undefined = undefined;

export const REMOTE_CONFIG_DEFAULTS = {
  settings_notice: "",
};

export interface HotUpdaterProgressEvent {
  progress: number;
  details: {
    completedFilesCount: number;
    totalFilesCount: number;
    files: Array<{
      downloadPath: string;
      status: string;
      progress: number;
      downloadedBytes?: number;
      totalBytes?: number;
    }>;
  };
}

export interface HotUpdaterClient {
  getAppVersion(): string;
  getChannel(): string;
  getDefaultChannel(): string;
  getCohort(): string;
  getBundleId(): string;
  getMinBundleId(): string;
  addListener(event: "onProgress", cb: (e: HotUpdaterProgressEvent) => void): () => void;
  checkForUpdate(opts?: Record<string, unknown>): Promise<{
    id: string;
    status: string;
    shouldForceUpdate?: boolean;
    message?: string;
    updateBundle(): Promise<boolean>;
  } | null>;
  reload(): Promise<void>;
  remoteConfig: {
    activeVersion?: string;
    fetchedAtMs?: number;
    fetchAndActivate(opts?: { force?: boolean }): Promise<boolean>;
    getString(key: string): string;
    getAll(): Record<string, unknown>;
    subscribe(listener: () => void): () => void;
  };
}

/** Hot Updater is disabled in local BakeNative builds (same null-contract as upstream without an OTA server). */
export const hotUpdater: HotUpdaterClient | null = null;
