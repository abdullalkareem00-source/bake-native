#!/usr/bin/env node
// The Windows e2e engine server: `bakeWindows` (a fresh debug app per attempt, `bake inspect` tree and core-side act)
// plus what only the OS has, through the native probe `bakenative-win-probe`
// (examples/windows/src/bin/win_probe.rs, stdio JSON lines, one per worker):
//
//   screenshots  PrintWindow(PW_RENDERFULLCONTENT) of the top window cropped to the BakeNativeView
//                (`observe({ pixels })` for toHaveScreenshot, `artifacts.screenshot`)
//   tree: 'core' (default) the core's view tree (`bake inspect tree`, needs a debug core)
//         'uia'  the UI Automation tree (what Narrator reads): role from AriaRole / ControlType,
//                name, testId = AutomationId, rect, states from the patterns
//   input: 'post' (default) PostMessage of WM_LBUTTONDOWN/UP at the node's center on screen (the
//                host's wndproc and hit test, no SendInput, no foreground window), keys as
//                WM_KEYDOWN / WM_CHAR / WM_KEYUP, scrolling as WM_MOUSEWHEEL; a viewport swipe
//                (`screen.swipe({ direction })`) is wheel notches, a point tap (`screen.tapAt`)
//                a posted click there
//          'core' `bake inspect act` (the core's dispatch only)
//          'uia'  the node's patterns (tree: 'uia' only): tap = Invoke (else Toggle,
//                SelectionItem, ExpandCollapse), check / uncheck = Toggle or ExpandCollapse to
//                that state, selectOption = SelectionItem.Select, fill = Value or RangeValue
//                SetValue, focus = SetFocus
//   launch: 'start' (default) the app starts with each attempt
//           'link'  it starts on `app.open(path)` (the target's `app.linkBase`, e.g.
//                `bake-parity5://`): the link's query becomes arguments (`?size=390x844&hold` ->
//                `--size 390x844 --hold`), after `args`
//   ready: 'inspect' (default) `bake inspect tree` lists views (a debug core)
//          'window' the window with an BakeNativeView is up (release builds, test hosts)
//          'hidden-window' the window with an BakeNativeView exists, including when hidden
//          { file }  that file exists (`{name}` is the link argument `name`)
//
// Keys (`keyboard/type`, `keyboard/press`, a locator's `press`) go to the focused window of the
// app's UI thread when it is the view or a field inside it, else to the view; posted messages
// carry no modifier state, so a key with modifiers is refused.
//
// Served with `serveEngine`:
//   node windows-engine.ts                 one connection over stdio (spawnTransport, the default)
//   node windows-engine.ts --listen 4320   a loopback TCP listener, one `serveEngine` per accepted
//                                           connection (socketTransport through an SSH tunnel; a
//                                           draft: never bound beyond 127.0.0.1)
// On the client, `windowsEngine(options)` is the target's engine: `connectEngine` with the
// manifest of the same engine (`describeEngine`, so the two sides cannot drift) and the
// `clock` / `net` / `perf` fixtures, which reach the app the server launched through its pid
// (`BAKE_E2E_APP_PID_FILE`, spawn mode only). Logging goes to stderr: stdout carries the protocol.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import {
  connectEngine,
  defineEngine,
  describeEngine,
  EngineError,
  serveEngine,
  spawnTransport,
} from '@e2e-dev/core/engine';
import { connect } from '../../cli/cli/client.ts';
import { resolveExpression, windowsApp, windowsFixtures } from './index.ts';

const VERSION = '0.1.0';
const SELF = fileURLToPath(import.meta.url);
const TREES = ['core', 'uia'];
const INPUTS = ['core', 'post', 'uia'];
const LAUNCHES = ['start', 'link'];

// The contract's key names as virtual keys (and the character WM_CHAR carries, if any).
const KEYS = {
  Enter: [0x0d, '\r'],
  Escape: [0x1b],
  Tab: [0x09, '\t'],
  Backspace: [0x08, '\b'],
  Delete: [0x2e],
  Space: [0x20, ' '],
  ArrowLeft: [0x25],
  ArrowUp: [0x26],
  ArrowRight: [0x27],
  ArrowDown: [0x28],
  Home: [0x24],
  End: [0x23],
  PageUp: [0x21],
  PageDown: [0x22],
};

/** A key of the contract grammar as a probe `key` request: `{ vk, char? }`. */
export function keyMessage(key) {
  if (typeof key !== 'string' || !key)
    throw new EngineError('UNSUPPORTED_CAPABILITY', `bake-windows-engine: no key ${JSON.stringify(key)}`, {
      retryable: false,
    });
  if (key.length > 1 && key.includes('+')) {
    throw new EngineError(
      'UNSUPPORTED_CAPABILITY',
      `bake-windows-engine: ${key}: posted keys carry no modifier state (no SendInput)`,
      { retryable: false },
    );
  }
  const named = KEYS[key];
  if (named) return { vk: named[0], ...(named[1] ? { char: named[1] } : {}) };
  if ([...key].length !== 1)
    throw new EngineError('UNSUPPORTED_CAPABILITY', `bake-windows-engine: unknown key ${key}`, { retryable: false });
  const upper = key.toUpperCase();
  // Letters and digits have their own virtual key; other characters arrive as WM_CHAR only.
  const vk = /^[A-Z0-9]$/.test(upper) ? upper.charCodeAt(0) : 0;
  return { vk, char: key };
}

/** A link's query as arguments: `?size=390x844&hold` -> ['--size', '390x844', '--hold']. */
export function linkArgs(link) {
  let url;
  try {
    url = new URL(link);
  } catch {
    throw new EngineError('INVALID_STATE', `bake-windows-engine: not a link: ${link}`, { retryable: false });
  }
  const args = [];
  for (const [k, v] of url.searchParams) args.push(`--${k}`, ...(v === '' ? [] : [v]));
  return args;
}

// ---------------------------------------------------------------------------------------------
// the probe

/** `bakenative-win-probe`: one process, one JSON request per line, answered in order. */
export function startProbe(path) {
  if (!existsSync(path))
    throw new EngineError(
      'ENGINE_FAILURE',
      `bake-windows-engine: the probe ${path} does not exist (build it: node examples/windows/windows.ts --debug --e2e --no-run)`,
      { retryable: false },
    );
  const child = spawn(path, [], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
  const waiting = new Map();
  let next = 1;
  let dead = null;
  createInterface({ input: child.stdout }).on('line', (line) => {
    let reply;
    try {
      reply = JSON.parse(line);
    } catch {
      return;
    }
    const w = waiting.get(reply.id);
    if (!w) return;
    waiting.delete(reply.id);
    if (reply.ok) w.resolve(reply);
    else
      w.reject(
        new EngineError('ENGINE_FAILURE', `bakenative-win-probe ${w.cmd}: ${reply.error}`, { retryable: false }),
      );
  });
  child.on('exit', (code) => {
    dead = `exited with ${code}`;
    for (const w of waiting.values())
      w.reject(new EngineError('ENGINE_FAILURE', `bakenative-win-probe ${dead}`, { retryable: false }));
    waiting.clear();
  });
  return {
    call(cmd: any, args: any = {}): Promise<any> {
      if (dead)
        return Promise.reject(new EngineError('ENGINE_FAILURE', `bakenative-win-probe ${dead}`, { retryable: false }));
      const id = next++;
      return new Promise((res, rej) => {
        waiting.set(id, { resolve: res, reject: rej, cmd });
        child.stdin.write(`${JSON.stringify({ id, cmd, ...args })}\n`);
      });
    },
    close() {
      if (dead) return;
      child.stdin.end(`${JSON.stringify({ cmd: 'exit' })}\n`);
      setTimeout(() => dead || child.kill(), 2000).unref();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// UIA tree -> SemanticNode

const CONTROL_ROLES = {
  Button: 'button',
  CheckBox: 'checkbox',
  ComboBox: 'combobox',
  Edit: 'textbox',
  Hyperlink: 'link',
  Image: 'img',
  List: 'list',
  ListItem: 'listitem',
  ProgressBar: 'progressbar',
  RadioButton: 'radio',
  Separator: 'separator',
  Slider: 'slider',
  Spinner: 'spinbutton',
  Tab: 'tablist',
  TabItem: 'tab',
  Text: 'text',
  ToolBar: 'toolbar',
  Group: 'group',
  Document: 'document',
};

/**
 * A UIA node (the probe's `uia-tree`) as an e2e SemanticNode. Refs are child-index paths from the
 * window (`u`, `u.0.2`); the frame's TitleBar (minimize / close) is left out.
 */
export function uiaToSemantic(n: any, revision: any, path = 'u'): any {
  const role = n.aria && n.aria !== 'text' && n.aria !== 'paragraph' ? n.aria : CONTROL_ROLES[n.type];
  const states: any = {};
  if (n.disabled) states.disabled = true;
  if (n.offscreen) states.hidden = true;
  if (n.focused) states.focused = true;
  // A toggle button (aria-pressed) is pressed; a checkbox or switch is checked.
  if (n.toggle !== undefined && n.type !== 'Button') states.checked = n.toggle === 1;
  if (n.toggle !== undefined && n.type === 'Button' && n.toggle === 1) states.pressed = true;
  if (n.expanded !== undefined) states.expanded = n.expanded;
  if (n.selected !== undefined) states.selected = n.selected;
  const value =
    n.value !== undefined && n.value !== ''
      ? n.value
      : n.range && Number.isFinite(n.range.value)
        ? String(n.range.value)
        : undefined;
  // What UIA says beyond the e2e node, for toHaveAttribute: the ControlType, AriaRole,
  // AutomationId, the patterns (comma separated, in the probe's order), HelpText, LandmarkType,
  // LiveSetting and the RangeValue bounds.
  const attributes = {
    controlType: n.type,
    ...(n.aria ? { ariaRole: n.aria } : {}),
    ...(n.id ? { automationId: n.id } : {}),
    ...(n.patterns?.length ? { patterns: n.patterns.join(',') } : {}),
    ...(n.help ? { helpText: n.help } : {}),
    ...(n.landmark ? { landmark: String(n.landmark) } : {}),
    ...(n.live ? { live: n.live } : {}),
    ...(n.range ? { rangeMin: String(n.range.min), rangeMax: String(n.range.max) } : {}),
  };
  const out: any = {
    ref: { id: path, revision },
    ...(path !== 'u' && role ? { role } : {}),
    ...(n.name ? { name: n.name.slice(0, 256) } : {}),
    ...(n.type === 'Text' && n.name ? { text: n.name.slice(0, 512) } : {}),
    ...(value !== undefined ? { value } : {}),
    ...(n.id ? { testId: n.id } : {}),
    ...(n.level ? { level: n.level } : {}),
    ...(Object.keys(states).length ? { states } : {}),
    ...(n.rect ? { rect: n.rect } : {}),
    ...(path !== 'u' ? { attributes } : {}),
  };
  const kids = (n.children ?? []).map((c, i) => [c, i]).filter(([c]) => c.type !== 'TitleBar');
  if (kids.length) out.children = kids.map(([c, i]) => uiaToSemantic(c, revision, `${path}.${i}`));
  return out;
}

function findRef(root, id) {
  let found;
  const walk = (n) => {
    if (found) return;
    if (n.ref.id === id) found = n;
    else for (const c of n.children ?? []) walk(c);
  };
  walk(root);
  return found;
}

// ---------------------------------------------------------------------------------------------
// the engine (server side)

function checkOptions(o) {
  if (!o || typeof o !== 'object') throw new TypeError('bake-windows-engine: options are required ({ exe })');
  const tree = o.tree ?? 'core';
  const input = o.input ?? 'post';
  if (!TREES.includes(tree))
    throw new TypeError(`bake-windows-engine: tree must be one of ${TREES.join(', ')}, got ${tree}`);
  if (!INPUTS.includes(input))
    throw new TypeError(`bake-windows-engine: input must be one of ${INPUTS.join(', ')}, got ${input}`);
  if (input === 'uia' && tree !== 'uia')
    throw new TypeError("bake-windows-engine: input 'uia' needs tree 'uia' (it invokes the observed UIA node)");
  const launch = o.launch ?? 'start';
  if (!LAUNCHES.includes(launch))
    throw new TypeError(`bake-windows-engine: launch must be one of ${LAUNCHES.join(', ')}, got ${launch}`);
  const ready = o.ready ?? 'inspect';
  if (!(
    ready === 'inspect' ||
    ready === 'window' ||
    ready === 'hidden-window' ||
    (typeof ready === 'object' && typeof ready.file === 'string' && ready.file)
  )) {
    throw new TypeError(
      `bake-windows-engine: ready must be 'inspect', 'window', 'hidden-window' or { file }, got ${JSON.stringify(ready)}`,
    );
  }
  return { ...o, tree, input, launch, ready };
}

/**
 * The engine the server serves: a Windows debug app (`exe`) observed through `tree` and driven
 * through `input`. JSON options (they cross `initialize`): `exe`, `probe` (default: next to the
 * exe), `args`, `env`, `driven` (default false: the real clock), `tree`, `input`, `launch`,
 * `ready`, `platform` (the label tests filter on, default 'windows'), `tapOffset` ({ x, y } DIPs
 * added to every posted tap: a deliberately broken hit test).
 */
export function bakeWindowsHost(options) {
  const o = checkOptions(options);
  const exe = resolve(o.exe);
  const probePath = resolve(o.probe ?? join(dirname(exe), 'bakenative-win-probe.exe'));
  const launchTimeoutMs = o.launchTimeoutMs ?? 30000;
  const app = windowsApp({
    exe,
    args: o.args ?? [],
    env: o.env ?? {},
    driven: o.driven ?? false,
    launchTimeoutMs,
    name: 'bake-windows-engine',
    waitForInspect: o.ready === 'inspect',
  });
  let probe = null;
  let win = null; // the probe's `window`: { top, view, scale, viewRect }
  let artifactsDir = null;
  let shots = 0;
  let revision = 0;
  let last = null; // the last observed SemanticNode root
  let linkArguments = []; // the arguments of the link that opened the app (launch: 'link')

  const probeCall = (cmd, args) => (probe ??= startProbe(probePath)).call(cmd, args);
  // A server that loses its connection without `dispose` still ends the app it launched (by pid).
  process.once('exit', () => {
    const pid = app.pid;
    if (pid)
      try {
        process.kill(pid);
      } catch {}
  });

  const findWindow = async () => {
    const deadline = Date.now() + 10000;
    let error;
    while (Date.now() < deadline) {
      try {
        win = await probeCall('window', { pid: app.pid, includeHidden: o.ready === 'hidden-window' });
        return;
      } catch (e) {
        error = e;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new EngineError('ENGINE_FAILURE', `bake-windows-engine: no window for ${exe}: ${error?.message}`, {
      retryable: false,
    });
  };

  /** `ready.file` with `{name}` replaced by the link argument `--name`'s value. */
  const readyFile = () => {
    if (typeof o.ready !== 'object') return null;
    return resolve(
      o.ready.file.replaceAll(/\{([A-Za-z0-9_-]+)\}/g, (_, name) => {
        const i = linkArguments.indexOf(`--${name}`);
        if (i < 0 || i + 1 >= linkArguments.length)
          throw new EngineError('INVALID_STATE', `bake-windows-engine: ready.file needs the link argument ${name}`, {
            retryable: false,
          });
        return linkArguments[i + 1];
      }),
    );
  };

  const launch = async () => {
    const file = readyFile();
    if (file) rmSync(file, { force: true });
    await app.launch(linkArguments);
    win = null;
    if (file) {
      const deadline = Date.now() + launchTimeoutMs;
      while (!existsSync(file)) {
        if (!app.pid)
          throw new EngineError('ENGINE_FAILURE', `bake-windows-engine: ${exe} exited before it wrote ${file}`, {
            retryable: false,
          });
        if (Date.now() > deadline)
          throw new EngineError(
            'ENGINE_FAILURE',
            `bake-windows-engine: ${exe} did not write ${file} within ${launchTimeoutMs} ms`,
            { retryable: false },
          );
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    await findWindow();
    const pidFile = process.env.BAKE_E2E_APP_PID_FILE;
    if (pidFile) writeFileSync(pidFile, String(app.pid));
  };

  const stop = async () => {
    win = null;
    await app.stop();
  };

  const capture = async (out) => {
    if (!win)
      throw new EngineError('INVALID_STATE', 'bake-windows-engine: the app is not running', { retryable: false });
    const shot = await probeCall('capture', { top: win.top, view: win.view, out });
    if (shot.nonBlack < 0.01)
      throw new EngineError(
        'ENGINE_FAILURE',
        `bake-windows-engine: PrintWindow returned a black image (${(shot.nonBlack * 100).toFixed(2)} % lit): is the session locked or not interactive?`,
        { retryable: true },
      );
    return shot;
  };

  const observe = async (_context?: any, options: any = {}) => {
    if (!win)
      throw new EngineError('INVALID_STATE', 'bake-windows-engine: the app is not running', { retryable: false });
    revision += 1;
    let root;
    if (o.tree === 'uia') {
      const { root: uia } = await probeCall('uia-tree', { top: win.top, view: win.view });
      root = uiaToSemantic(uia, String(revision));
    } else {
      ({ root } = await app.observeTree());
    }
    last = root;
    const snapshot: any = { root, viewport: { width: win.viewRect.width, height: win.viewRect.height } };
    if (options.pixels) {
      const file = join(tmpdir(), `bake-windows-engine-${process.pid}-${revision}.png`);
      try {
        const shot = await capture(file);
        snapshot.pixels = {
          data: new Uint8Array(readFileSync(file)),
          mediaType: 'image/png',
          width: shot.width,
          height: shot.height,
          scale: shot.scale,
        };
      } finally {
        rmSync(file, { force: true });
      }
    }
    return snapshot;
  };

  /** The node of `ref` in the last observation (`fresh`: in a new one). */
  const nodeOf = async (ref, fresh = false) => {
    let node = !fresh && last && findRef(last, ref.id);
    if (!node) {
      await observe();
      node = findRef(last, ref.id);
    }
    if (!node) throw new EngineError('NODE_STALE', `bake-windows-engine: ${ref.id} is gone`, { retryable: true });
    return node;
  };

  const running = () => {
    if (!win)
      throw new EngineError('INVALID_STATE', 'bake-windows-engine: the app is not running', { retryable: false });
    return win;
  };

  /** One key of the contract grammar, posted (see the header). */
  const pressKey = (key) => probeCall('key', { view: running().view, ...keyMessage(key) });

  /**
   * Scrolls the page with wheel messages at the view's center until the node is inside the
   * view (rects are what is on screen: core rects less the scroll, UIA rects as measured).
   */
  const scrollIntoView = async (ref) => {
    const { view, viewRect } = running();
    for (let i = 0; i < 60; i += 1) {
      const node = await nodeOf(ref, true);
      if (!node.rect)
        throw new EngineError('NOT_ACTIONABLE', `bake-windows-engine: ${ref.id} has no rect`, { retryable: false });
      const { y, height } = node.rect;
      if (y >= 0 && y + height <= viewRect.height) return;
      // A notch (120) scrolls a few lines; positive turns the wheel away (the page moves down).
      const notches = Math.max(1, Math.min(5, Math.round(Math.abs(y < 0 ? y : y + height - viewRect.height) / 100)));
      await probeCall('wheel', {
        view,
        x: viewRect.width / 2,
        y: viewRect.height / 2,
        dy: (y < 0 ? 120 : -120) * notches,
      });
      await new Promise((r) => setTimeout(r, 120));
    }
    throw new EngineError('NOT_ACTIONABLE', `bake-windows-engine: ${ref.id} did not scroll into the view`, {
      retryable: false,
    });
  };

  /**
   * A swipe as a PC person scrolls: wheel notches at (x, y) in the view's DIPs. `up` moves the
   * content up (the page scrolls down), as a finger swipe would; the page scrolls vertically only.
   */
  const wheelSwipe = async (x, y, direction, momentum) => {
    if (direction !== 'up' && direction !== 'down') {
      throw new EngineError(
        'UNSUPPORTED_CAPABILITY',
        `bake-windows-engine: a ${direction} swipe (the wheel scrolls up and down)`,
        { retryable: false },
      );
    }
    const notches = momentum === 'fast' ? 6 : momentum === 'slow' ? 2 : 3;
    await probeCall('wheel', { view: running().view, x, y, dy: (direction === 'up' ? -120 : 120) * notches });
  };

  const uiaAct = async (ref: any, pattern: any, value?: any) => {
    if (!ref.id.startsWith('u'))
      throw new EngineError('NODE_STALE', `bake-windows-engine: ${ref.id} is not a UIA node`, { retryable: true });
    const path = ref.id.split('.').slice(1).map(Number);
    await probeCall('uia-act', { top: running().top, path, pattern, ...(value !== undefined ? { value } : {}) });
  };

  const perform = async (ref, action) => {
    const kind = action.kind;
    if (kind === 'press') return pressKey(action.key);
    if (o.input === 'core') {
      if (o.tree !== 'core')
        throw new EngineError('UNSUPPORTED_CAPABILITY', "bake-windows-engine: input 'core' needs tree 'core'", {
          retryable: false,
        });
      return app.act(ref, action);
    }
    if (o.input === 'uia') {
      const node = await nodeOf(ref);
      const patterns = node.attributes?.patterns?.split(',') ?? [];
      switch (kind) {
        case 'tap':
          return uiaAct(ref, 'tap');
        case 'check':
        case 'uncheck':
          return uiaAct(ref, patterns.includes('Toggle') ? 'Toggle' : 'ExpandCollapse', kind === 'check');
        case 'selectOption':
          return uiaAct(ref, 'SelectionItem');
        case 'focus':
          return uiaAct(ref, 'SetFocus');
        case 'fill':
        case 'clear': {
          const value = kind === 'clear' ? '' : String(action.value);
          return patterns.includes('Value') || !patterns.includes('RangeValue')
            ? uiaAct(ref, 'Value', value)
            : uiaAct(ref, 'RangeValue', Number(value));
        }
        case 'scrollIntoView':
          return scrollIntoView(ref);
        default:
          throw new EngineError('UNSUPPORTED_CAPABILITY', `bake-windows-engine: ${kind} with input 'uia'`, {
            retryable: false,
          });
      }
    }
    // input 'post'
    if (kind === 'scrollIntoView') return scrollIntoView(ref);
    if (kind === 'swipe') {
      // On the observation root: the viewport swipe, at the view's center.
      const node = await nodeOf(ref, true);
      const r = node.rect ?? { x: 0, y: 0, width: running().viewRect.width, height: running().viewRect.height };
      return wheelSwipe(r.x + r.width / 2, r.y + r.height / 2, action.direction, action.momentum);
    }
    if (kind !== 'tap') {
      if (o.tree === 'core') return app.act(ref, action);
      throw new EngineError('UNSUPPORTED_CAPABILITY', `bake-windows-engine: ${kind} with input 'post' and tree 'uia'`, {
        retryable: false,
      });
    }
    const node = await nodeOf(ref, true);
    if (!node.rect)
      throw new EngineError('NOT_ACTIONABLE', `bake-windows-engine: ${ref.id} has no rect`, { retryable: false });
    const off = o.tapOffset ?? { x: 0, y: 0 };
    // Rects are the view's DIPs as on screen (core rects less the page's and the containers'
    // scroll offsets; UIA rects as the probe measured them from the view).
    await probeCall('click', {
      view: running().view,
      x: node.rect.x + node.rect.width / 2 + (off.x ?? 0),
      y: node.rect.y + node.rect.height / 2 + (off.y ?? 0),
    });
  };

  const actions: any =
    o.input === 'uia'
      ? ['tap', 'fill', 'clear', 'press', 'check', 'uncheck', 'focus', 'selectOption', 'scrollIntoView']
      : o.input === 'post'
        ? ['tap', 'fill', 'clear', 'press', 'scrollIntoView', 'swipe']
        : ['tap', 'fill', 'clear', 'press'];

  /** Point actions (`screen.tapAt`, `screen.swipe` at a point), posted: input 'post' only. */
  const performAt = async (point, action) => {
    const off = o.tapOffset ?? { x: 0, y: 0 };
    if (action.kind === 'tap')
      return probeCall('click', { view: running().view, x: point.x + (off.x ?? 0), y: point.y + (off.y ?? 0) });
    if (action.kind === 'swipe') return wheelSwipe(point.x, point.y, action.direction, action.momentum);
    throw new EngineError('UNSUPPORTED_CAPABILITY', `bake-windows-engine: ${action.kind} at a point`, {
      retryable: false,
    });
  };

  return defineEngine({
    name: 'bake-windows-engine',
    version: VERSION,
    spiVersion: 1,
    // The platform label tests filter on (`platforms`): 'windows', or one per target kind.
    platform: o.platform ?? 'windows',
    workers: 1,
    isolation: 'attempt',
    startAttempt: async (context) => {
      artifactsDir = context.artifactsDir;
      shots = 0;
      app.routes = [];
      linkArguments = [];
      // launch: 'link' starts the app on app.open(path) (session.openLink).
      if (o.launch === 'start') await launch();
    },
    endAttempt: () => stop(),
    dispose: async () => {
      await stop();
      probe?.close();
      probe = null;
    },
    observe,
    locate: async (expression) => resolveExpression(expression, (await observe()).root),
    actions,
    perform,
    ...(o.input === 'post' ? { performAt, pointerActions: ['tap', 'swipe'] } : {}),
    keyboard: {
      type: async (text, { replace }) => {
        const { view } = running();
        if (replace)
          throw new EngineError(
            'UNSUPPORTED_CAPABILITY',
            'bake-windows-engine: type with replace (select-all needs Ctrl, which posted keys cannot carry)',
            { retryable: false },
          );
        const sent = await probeCall('key', { view, text });
        if (!sent.focusedField)
          throw new EngineError('NOT_ACTIONABLE', 'bake-windows-engine: no text field has focus', { retryable: false });
      },
      press: async (key) => {
        await pressKey(key);
      },
    },
    session: {
      restart: () => (o.launch === 'link' && !linkArguments.length ? app.stop() : launch()),
      ...(o.launch === 'link'
        ? {
            openLink: async (url) => {
              linkArguments = linkArgs(url);
              await launch();
            },
          }
        : {}),
    },
    artifacts: {
      screenshot: async (label) => {
        if (!artifactsDir)
          throw new EngineError('INVALID_STATE', 'bake-windows-engine: screenshot outside an attempt', {
            retryable: false,
          });
        shots += 1;
        const name = (label ?? 'screenshot').replaceAll(/[^A-Za-z0-9._-]/g, '_').slice(0, 64) || 'screenshot';
        const relative = join('screenshots', `${String(shots).padStart(3, '0')}-${name}.png`);
        mkdirSync(join(artifactsDir, 'screenshots'), { recursive: true });
        await capture(join(artifactsDir, relative));
        return relative;
      },
    },
    doctor: async () => {
      const checks = [];
      checks.push(
        existsSync(exe)
          ? { id: 'app-exe', status: 'pass', message: exe }
          : {
              id: 'app-exe',
              status: 'fail',
              message: `${exe} is missing: node examples/windows/windows.ts --debug --e2e --no-run`,
            },
      );
      if (!existsSync(probePath)) {
        checks.push({
          id: 'probe',
          status: 'fail',
          message: `${probePath} is missing: node examples/windows/windows.ts --debug --e2e --no-run`,
        });
        return checks;
      }
      checks.push({ id: 'probe', status: 'pass', message: probePath });
      const p = startProbe(probePath);
      try {
        const s = await p.call('session');
        const where = `session ${s.session} (console ${s.consoleSession}), ${s.windowStation || '?'}\\${s.desktop || '?'}, input desktop ${s.inputDesktop ?? 'not reachable'}`;
        checks.push(
          !s.interactive
            ? {
                id: 'interactive-session',
                status: 'fail',
                message: `${where}: run the server in the logged-on user's session on WinSta0 (a Task Scheduler task "only when the user is logged on"), not as a service or from an sshd session`,
              }
            : s.shown
              ? { id: 'interactive-session', status: 'pass', message: where }
              : {
                  id: 'interactive-session',
                  status: 'warn',
                  message: `${where}: the desktop is not on screen (locked, or another desktop). Captures, posted input and UIA worked on a desktop nobody sees (a CreateDesktop desktop; a locked screen is not verified), but nobody can watch the run`,
                },
        );
      } finally {
        p.close();
      }
      return checks;
    },
  });
}

// ---------------------------------------------------------------------------------------------
// the client side: the target's engine

/**
 * The target's engine: `connectEngine` to the server, spawned per connection on this machine
 * (`transport` defaults to `spawnTransport` of this file), with the `clock` / `net` / `perf`
 * fixtures run here against the app the server launched (its pid file; spawn mode only).
 * `options` are the server's (`bakeWindowsHost`), relative paths against the project root.
 */
export function windowsEngine(options: any, { transport }: any = {}) {
  const o = checkOptions(options);
  const pidFile = join(tmpdir(), `bake-windows-engine-${process.pid}-${Math.random().toString(36).slice(2)}.pid`);
  const appPid = () => {
    try {
      return Number(readFileSync(pidFile, 'utf8'));
    } catch {
      throw new EngineError(
        'INVALID_STATE',
        'bake-windows-engine: the app pid is unknown (fixtures need the spawn transport)',
        { retryable: false },
      );
    }
  };
  const remote = {
    routes: [],
    client: null,
    pid: null,
    async ask(query) {
      const pid = appPid();
      if (pid !== this.pid) {
        this.client = await connect({ target: 'windows', pid, timeoutMs: 5000 });
        this.pid = pid;
      }
      const answer = await this.client.ask(query);
      if (answer.status !== 0)
        throw new EngineError(
          'ENGINE_FAILURE',
          `bake inspect ${query.query}: ${answer.reply?.error ?? `status ${answer.status}`}`,
          { retryable: false },
        );
      return answer.reply;
    },
  };
  return connectEngine({
    manifest: describeEngine(bakeWindowsHost(o)),
    transport:
      transport ?? spawnTransport({ command: process.execPath, args: [SELF], env: { BAKE_E2E_APP_PID_FILE: pidFile } }),
    initializationOptions: o,
    fixtures: {
      ...windowsFixtures(remote),
      // The app process the server launched (spawn mode): for a tool run against it as a test
      // step (bakenative-uia-check's event checks).
      host: (context) =>
        context.fixture(
          'host',
          { pid: async () => appPid() },
          { pid: { kind: 'resource', label: () => 'host.pid()' } },
        ),
    },
  });
}

// ---------------------------------------------------------------------------------------------
// the server process

/** Serves one engine per accepted connection on 127.0.0.1:`port` (socketTransport). Draft. */
export function listen(port, { host = '127.0.0.1' } = {}) {
  if (host !== '127.0.0.1' && host !== '::1')
    throw new Error('bake-windows-engine: listens on loopback only (reach it through an SSH tunnel)');
  const server = createServer((socket) => {
    serveEngine((opts) => bakeWindowsHost(opts), { input: socket, output: socket })
      .catch((e) => console.error(`bake-windows-engine: ${e.message}`))
      .finally(() => socket.destroy());
  });
  server.listen(port, host, () =>
    console.error(`bake-windows-engine: listening on ${host}:${(server.address() as any).port}`),
  );
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === SELF) {
  const i = process.argv.indexOf('--listen');
  if (i >= 0) listen(Number(process.argv[i + 1] ?? 4320));
  else {
    await serveEngine((opts) => bakeWindowsHost(opts));
    process.exit(0);
  }
}
