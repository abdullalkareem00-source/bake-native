import type { EngineHandle } from '@e2e-dev/core/engine';
import type { EngineTransport } from '@e2e-dev/core/engine';
import type { BakeWindowsFixtures } from './index';

/** Options of the Windows engine server (JSON: they cross the protocol's `initialize`). */
export interface WindowsEngineOptions {
  /** The debug BakeNative exe (examples/windows `--debug`), relative to the project root. */
  exe: string;
  /** bakenative-win-probe.exe; default: next to `exe` (`windows.ts --e2e` stages it there). */
  probe?: string;
  args?: string[];
  env?: Record<string, string>;
  /** BAKE_CLOCK=driven (default false: the real clock). */
  driven?: boolean;
  launchTimeoutMs?: number;
  /** Where locators resolve: the core's view tree (default, debug core) or UI Automation. */
  tree?: 'core' | 'uia';
  /**
   * How actions reach the app: posted window messages (default: taps, keys, wheel scrolling),
   * `bake inspect act`, or the UIA node's patterns (tap = Invoke, check / uncheck = Toggle or
   * ExpandCollapse, selectOption = SelectionItem, fill = Value or RangeValue, focus = SetFocus).
   */
  input?: 'post' | 'core' | 'uia';
  /** When the app starts: with each attempt (default), or on `app.open(path)` through the target's `app.linkBase` (the link's query becomes arguments). */
  launch?: 'start' | 'link';
  /** When a launched app is ready: `bake inspect tree` lists views (default), its window exists (optionally hidden), or a file exists (`{name}`: the link argument). */
  ready?: 'inspect' | 'window' | 'hidden-window' | { file: string };
  /** The platform label tests filter on with `platforms` (default 'windows'). */
  platform?: string;
  /** DIPs added to every posted tap (a deliberately broken hit test). */
  tapOffset?: { x?: number; y?: number };
}

/** The app process the server launched (spawn mode), for a tool run against it as a test step. */
export interface HostFixture {
  pid(): Promise<number>;
}

/** The target's engine: connectEngine to the server (spawnTransport by default) plus the fixtures. */
export function windowsEngine(
  options: WindowsEngineOptions,
  transport?: { transport?: EngineTransport },
): EngineHandle<BakeWindowsFixtures & { host: HostFixture }>;
/** Starts the native Windows probe used by the engine. */
export function startProbe(path: string): {
  call(cmd: string, args?: Record<string, unknown>): Promise<Record<string, unknown>>;
  close(): void;
};
/** A key of the contract grammar as a posted key: its virtual key and the character WM_CHAR carries. */
export function keyMessage(key: string): { vk: number; char?: string };
/** A link's query as arguments: `?size=390x844&hold` -> ['--size', '390x844', '--hold']. */
export function linkArgs(link: string): string[];
/** The engine the server serves (`serveEngine(bakeWindowsHost)`). */
export function bakeWindowsHost(options: WindowsEngineOptions): EngineHandle;
/** A UIA node from the probe as an e2e SemanticNode (refs are child-index paths: `u.0.2`). */
export function uiaToSemantic(node: unknown, revision: string, path?: string): unknown;
/** A loopback TCP listener serving one engine per connection (socketTransport). Draft. */
export function listen(port: number, options?: { host?: string }): import('node:net').Server;
