// The adb fixture. See adb.ts.

export const RESERVED_ANDROID_SERIALS: readonly string[];
export function checkAndroidSerial(serial: string | undefined, from?: string): string;

export interface AdbOptions {
  serial: string;
  /** ADB_SERVER_SOCKET, e.g. tcp:127.0.0.1:15037 (a remote adb server through a tunnel). */
  server?: string;
  adb?: string;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
  exec?: (file: string, args: string[], options: object) => Promise<{ stdout: Buffer; stderr: Buffer }>;
}

export interface Adb {
  readonly serial: string;
  readonly server: string | null;
  raw(args: string[], options?: { timeoutMs?: number }): Promise<Buffer>;
  shell(command: string, options?: { timeoutMs?: number }): Promise<string>;
  execOut(command: string): Promise<Buffer>;
  /** The screen as a PNG at device pixels. */
  screencap(): Promise<Buffer>;
  push(local: string, remote: string): Promise<void>;
  install(apk: string, options?: { replace?: boolean }): Promise<void>;
  runAs(pkg: string, command: string): Promise<string>;
  broadcast(action: string, extras?: Record<string, string>): Promise<string>;
  getprop(name: string): Promise<string>;
  /** `size` [w, h] px or null (reset); `density` dpi or null (reset). */
  display(options: { size?: [number, number] | null; density?: number | null }): Promise<void>;
  fontScale(scale: number): Promise<void>;
  /** Undoes every override this instance made; returns the errors (never throws). */
  reset(): Promise<string[]>;
}

export function createAdb(options: AdbOptions): Adb;

/** `test.extend({ adb: adbFixture() })`: serial from E2E_ANDROID_SERIAL, server from E2E_ADB_SERVER_SOCKET. */
export function adbFixture(
  options?: Partial<AdbOptions>,
): (fixtures: {}, use: (adb: Adb) => Promise<void>) => Promise<void>;
