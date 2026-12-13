// The Android accessibility tree as lines, for a11y/android.e2e.ts (what TalkBack reads:
// `uiautomator dump`, the AccessibilityNodeInfo tree), and the checks on the provider the parity5
// host reports (moved here from parity5/a11y-hosts-mobile.ts; the expected lines and the line
// diff are parity5/a11y-hosts.ts's, shared with the other hosts).

const clean = (s) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();

/** `uiautomator dump` XML -> nested {class, text, desc, id, bounds, children}. */
export function parseUiautomator(xml) {
  const root = { children: [] };
  const stack = [root];
  const re = /<node\b([^>]*?)(\/?)>|<\/node>/g;
  let m;
  while ((m = re.exec(xml))) {
    if (m[0] === '</node>') {
      stack.pop();
      continue;
    }
    const attrs = {};
    for (const a of m[1].matchAll(/([\w-]+)="([^"]*)"/g))
      attrs[a[1]] = a[2]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'");
    const n = {
      class: attrs.class,
      text: attrs.text,
      desc: attrs['content-desc'],
      id: attrs['resource-id'],
      pkg: attrs.package,
      bounds: attrs.bounds,
      checkable: attrs.checkable === 'true',
      checked: attrs.checked === 'true',
      selected: attrs.selected === 'true',
      enabled: attrs.enabled !== 'false',
      hint: attrs.hint,
      children: [],
    };
    stack.at(-1).children.push(n);
    if (m[2] !== '/') stack.push(n);
  }
  return root.children;
}

/** The Android tree -> lines: the virtual nodes of the Octane view's AccessibilityNodeProvider
 *  (its host is the node with the provider's root bounds and children) and the native control
 *  views in it. A Compose control is one line: the node carrying its test tag (resource-id) or
 *  its control class, named by the first content-desc in it; its wrappers and parts are not. */
export function androidLines(tree, provider) {
  const want = String(provider.bounds);
  const boundsOf = (n) => (n.bounds?.match(/-?\d+/g) ?? []).map(Number);
  // The deepest such node (a wrapper with the same bounds and one child, as a sheet's
  // ViewFactoryHolder, is not the host).
  const matches = (n) => String(boundsOf(n)) === want && n.children.length === (provider.children ?? []).length;
  const find = (n) => n.children.map(find).find(Boolean) ?? (matches(n) ? n : null);
  let host = null;
  for (const n of tree) {
    host = find(n);
    if (host) break;
  }
  if (!host) throw new Error('uiautomator: no node matches the provider host');
  const CONTROL = new Set(['CheckBox', 'Switch', 'RadioButton', 'SeekBar', 'ProgressBar', 'Spinner', 'EditText']);
  const short = (n) =>
    String(n.class ?? '')
      .split('.')
      .pop();
  const firstDesc = (n) => clean(n.desc) || n.children.map(firstDesc).find(Boolean) || '';
  const lines = [];
  function compose(n, depth) {
    // Down the wrappers to the control node (test tag or control class).
    const hit = (x) => (x.id || CONTROL.has(short(x)) ? x : x.children.map(hit).find(Boolean));
    const named = (x) => (clean(x.desc) ? x : x.children.map(named).find(Boolean));
    const c = hit(n) ?? named(n);
    const tagged = (x) => (x.id ? x : x.children.map(tagged).find(Boolean));
    if (c)
      lines.push({
        depth,
        role: short(c),
        name: firstDesc(c) || clean(c.text),
        id: (tagged(n)?.id ?? '').split('/').pop(),
      });
  }
  (function walk(items, depth) {
    for (const n of items) {
      const cls = short(n);
      if (cls === 'ComposeView') {
        compose(n, depth);
        continue;
      }
      lines.push({ depth, role: cls, name: clean(n.desc || n.text || ''), id: (n.id ?? '').split('/').pop() });
      if (cls === 'EditText') continue;
      walk(n.children, depth + 1);
    }
  })(host.children, 0);
  return lines;
}

/** The open `<dialog>` presented as a sheet (a modal dialog node), if any. */
export function openSheet(n) {
  if ((n.role === 'dialog' || n.role === 'alertdialog') && n.states?.modal) return n;
  for (const c of n.children ?? []) {
    const d = openSheet(c);
    if (d) return d;
  }
  return null;
}

/** Which semantic nodes the provider reports visible to the user (uiautomator lists only those). */
export function providerVisibility(provider) {
  const visible = new Map();
  (function walk(n) {
    if (n.id != null && n.id >= 0) visible.set(n.id, n.visible !== false);
    (n.children ?? []).forEach(walk);
  })(provider);
  return visible;
}

/**
 * RangeInfo of the provider's virtual nodes must be the core's range (min / max / now), not a
 * guess from the value text; a platform view (`view`: a Compose slider, a ProgressBar) reports its
 * own. Returns { problems, checked }.
 */
export function rangeProblems(coreRoot, provider) {
  const ranges = new Map();
  (function walk(n) {
    if (n.id != null && n.range) ranges.set(n.id, n.range);
    (n.children ?? []).forEach(walk);
  })(coreRoot);
  const problems = [];
  let checked = 0;
  (function walk(n) {
    if (n.id != null && n.id >= 0 && !n.view && ranges.has(n.id)) {
      const r = ranges.get(n.id);
      // An unbounded side is null on both (JSON has no infinity).
      const near = (a, b) => (a == null || b == null ? a == b : Math.abs(a - b) < 1e-3);
      if (!n.range || !near(n.range[0], r.min) || !near(n.range[1], r.max) || !near(n.range[2], r.now)) {
        problems.push(`range of node ${n.id}: provider ${JSON.stringify(n.range ?? null)}, core ${JSON.stringify(r)}`);
      }
      checked++;
    }
    (n.children ?? []).forEach(walk);
  })(provider);
  return { problems, checked };
}
