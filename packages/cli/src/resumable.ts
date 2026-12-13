// Build-time Qwik-style 0-hydration QRL extractor for Octane `--resumable` native builds.
//
// Zero application/service code changes: analyzes Octane's compiled static `universalPlan`
// and `useState` hooks on each screen component, pairs each plan node 1:1 against the actual
// DFS node indices recorded by `previewCommit` (matching BN2B `frame.baked` row indices),
// and consolidates each screen's state, DOM updaters, and self-contained event handlers into
// ONE per-screen QRL chunk (`chunks/qrl-screen[-<slug>]-<hash8>.hbc`, ~1 KiB).
//
// Grouping QRL handlers per screen (rather than 1 file per handler) keeps total emitted `.hbc`
// files O(screens) instead of O(screens × buttons), avoids `mmap` VM entry / `.hbc` header
// multiplication on 100+ screen apps, and cuts first-tap `evalChunk` calls to a single sync eval
// while Hermes still demand-pages individual handler functions lazily and dynamic `import(...)`
// targets remain separate lazy chunks.
//
// On first interaction, the boot shell resolves the tapped node's baked DFS index in O(1) via
// `__bn.bakedNodeIndex(key)`, synchronously evaluates ONLY the active screen's QRL chunk,
// and patches bound baked nodes directly via `__bn.bakedNode(idx)` + `__bn.text` / `__bn.className`
// without ever loading `vendor`, `app-main`, or full route chunks. Any unhandled event or
// structural state update escalates seamlessly via `wake()`.

import { createHash } from 'node:crypto';
import { freeReferences } from './fail-closed.ts';
import { resolveTag } from '@bake-native/core/host';

export interface QrlScreenChunk {
  /** Logical chunk ID registered via `__bnChunk.d(logicalId, ...)`. */
  logicalId: string;
  /** Physical content-hashed `.hbc` path (`chunks/qrl-screen[-<slug>]-<hash8>.hbc`). */
  id: string;
  jsRel: string;
  hbcRel: string;
  code: string;
}

export interface ResumableQrlPlan {
  /** Serialized initial state values, indexed by state slot. */
  initialStateJson: string;
  /** Map from stateIdx -> array of JS updater expressions `(s) => { ... }`. */
  updatersJs: string;
  /** Extracted self-contained event handlers for this screen (`"<bakedIdx>:<eventType>" -> fnExpr`). */
  handlers: { eventKey: string; code: string }[];
  /** Single consolidated per-screen QRL chunk (`chunks/qrl-screen[-<slug>]-<hash8>.hbc`). */
  chunk: QrlScreenChunk;
  /** Number of state slots extracted. */
  stateCount: number;
}

const SAFE_GLOBALS = new Set([
  'undefined',
  'null',
  'true',
  'false',
  'NaN',
  'Infinity',
  'String',
  'Number',
  'Boolean',
  'Array',
  'Object',
  'Math',
  'JSON',
  'Date',
  'RegExp',
  'Error',
  'TypeError',
  'Promise',
  'Map',
  'Set',
  'parseInt',
  'parseFloat',
  'isNaN',
  'isFinite',
  'console',
  'setTimeout',
  'clearTimeout',
  'queueMicrotask',
  'require',
]);

// Tags whose text is collapsed onto the element node itself (not a separate child Text node)
// in `signal-driver.js` / `baked-format.js`.
const TEXT_TAG_IDS = new Set([
  1, // Text (#text)
  20, // p
  21, // h1
  22, // h2
  23, // h3
  24, // h4
  25, // h5
  26, // h6
  27, // span
  28, // label
  38, // p (alternate tag id check via node.text)
]);

function flattenBakedNodes(root: any): any[] {
  const out: any[] = [];
  (function walk(node: any) {
    for (const c of node?.children ?? []) {
      out.push(c);
      walk(c);
    }
  })(root);
  return out;
}

function collectAstChildren(node: any): any[] {
  if (!node || typeof node !== 'object') return [];
  const out: any[] = [];
  for (const [k, v] of Object.entries(node)) {
    if (k === 'start' || k === 'end' || k === 'type' || k === 'loc') continue;
    if (Array.isArray(v)) {
      for (const item of v) {
        if (item && typeof item === 'object' && typeof item.type === 'string') out.push(item);
      }
    } else if (v && typeof v === 'object' && typeof (v as any).type === 'string') {
      out.push(v);
    }
  }
  return out;
}

function evalLiteralNode(node: any): { ok: true; value: any } | { ok: false } {
  if (!node) return { ok: false };
  if (node.type === 'Literal') return { ok: true, value: node.value };
  if (node.type === 'Identifier' && node.name === 'undefined') return { ok: true, value: undefined };
  if (node.type === 'UnaryExpression' && node.operator === '-' && node.argument?.type === 'Literal' && typeof node.argument.value === 'number') {
    return { ok: true, value: -node.argument.value };
  }
  if (node.type === 'ArrayExpression') {
    const arr: any[] = [];
    for (const el of node.elements) {
      const r = evalLiteralNode(el);
      if (!r.ok) return { ok: false };
      arr.push(r.value);
    }
    return { ok: true, value: arr };
  }
  if (node.type === 'ObjectExpression') {
    const obj: Record<string, any> = {};
    for (const prop of node.properties) {
      if (prop.type !== 'Property' || prop.computed) return { ok: false };
      const key = prop.key.type === 'Identifier' ? prop.key.name : prop.key.type === 'Literal' ? String(prop.key.value) : null;
      if (key === null) return { ok: false };
      const val = evalLiteralNode(prop.value);
      if (!val.ok) return { ok: false };
      obj[key] = val.value;
    }
    return { ok: true, value: obj };
  }
  return { ok: false };
}

function collectPatternNames(pat: any, out: Set<string>) {
  if (!pat) return;
  if (pat.type === 'Identifier') out.add(pat.name);
  else if (pat.type === 'AssignmentPattern') collectPatternNames(pat.left, out);
  else if (pat.type === 'RestElement') collectPatternNames(pat.argument, out);
  else if (pat.type === 'ArrayPattern') {
    for (const el of pat.elements ?? []) collectPatternNames(el, out);
  } else if (pat.type === 'ObjectPattern') {
    for (const p of pat.properties ?? []) {
      collectPatternNames(p.type === 'RestElement' ? p.argument : p.value, out);
    }
  }
}

interface RefOccur {
  name: string;
  start: number;
  end: number;
  isCallCallee: boolean;
}

/**
 * Collects all free identifier references inside `node` (excluding locally bound variables,
 * parameters, member property names, and object literal keys).
 */
function collectFreeReferences(node: any, initialBound: Set<string>): RefOccur[] {
  const refs: RefOccur[] = [];

  function walk(n: any, bound: Set<string>, parent?: any, parentKey?: string) {
    if (!n || typeof n !== 'object') return;
    switch (n.type) {
      case 'Identifier': {
        // Ignore non-computed property keys (obj.prop, { prop: 1 })
        if (parent?.type === 'MemberExpression' && parentKey === 'property' && !parent.computed) return;
        if (parent?.type === 'Property' && parentKey === 'key' && !parent.computed) return;
        if (parent?.type === 'VariableDeclarator' && parentKey === 'id') return;
        if (parent?.type === 'FunctionDeclaration' && parentKey === 'id') return;
        if (parent?.type === 'FunctionExpression' && parentKey === 'id') return;
        if (parent?.type === 'LabeledStatement' && parentKey === 'label') return;
        if (parent?.type === 'BreakStatement' || parent?.type === 'ContinueStatement') return;
        if (!bound.has(n.name)) {
          refs.push({
            name: n.name,
            start: n.start,
            end: n.end,
            isCallCallee: parent?.type === 'CallExpression' && parentKey === 'callee',
          });
        }
        return;
      }
      case 'ArrowFunctionExpression':
      case 'FunctionExpression':
      case 'FunctionDeclaration': {
        const next = new Set(bound);
        if (n.id?.name) next.add(n.id.name);
        for (const p of n.params ?? []) collectPatternNames(p, next);
        walk(n.body, next, n, 'body');
        return;
      }
      case 'BlockStatement': {
        const next = new Set(bound);
        for (const stmt of n.body ?? []) {
          if (stmt.type === 'VariableDeclaration') {
            for (const d of stmt.declarations ?? []) collectPatternNames(d.id, next);
          } else if (stmt.type === 'FunctionDeclaration' && stmt.id?.name) {
            next.add(stmt.id.name);
          }
        }
        for (const stmt of n.body ?? []) walk(stmt, next, n, 'body');
        return;
      }
      case 'CatchClause': {
        const next = new Set(bound);
        collectPatternNames(n.param, next);
        walk(n.body, next, n, 'body');
        return;
      }
      case 'ForStatement':
      case 'ForInStatement':
      case 'ForOfStatement': {
        const next = new Set(bound);
        const init = n.init ?? n.left;
        if (init?.type === 'VariableDeclaration') {
          for (const d of init.declarations ?? []) collectPatternNames(d.id, next);
        }
        for (const [k, v] of Object.entries(n)) {
          if (k === 'start' || k === 'end' || k === 'type' || k === 'loc') continue;
          if (Array.isArray(v)) for (const item of v) walk(item, next, n, k);
          else walk(v, next, n, k);
        }
        return;
      }
      case 'Property': {
        if (n.computed) walk(n.key, bound, n, 'key');
        walk(n.value, bound, n, 'value');
        return;
      }
      case 'MemberExpression': {
        walk(n.object, bound, n, 'object');
        if (n.computed) walk(n.property, bound, n, 'property');
        return;
      }
      default: {
        for (const [k, v] of Object.entries(n)) {
          if (k === 'start' || k === 'end' || k === 'type' || k === 'loc') continue;
          if (Array.isArray(v)) for (const item of v) walk(item, bound, n, k);
          else walk(v, bound, n, k);
        }
      }
    }
  }

  walk(node, initialBound);
  return refs;
}

function applyRewrites(source: string, baseStart: number, baseEnd: number, edits: { start: number; end: number; text: string }[]): string {
  const sorted = [...edits].sort((a, b) => a.start - b.start);
  let out = '';
  let cursor = baseStart;
  for (const e of sorted) {
    if (e.start < cursor || e.end > baseEnd) continue;
    out += source.slice(cursor, e.start) + e.text;
    cursor = e.end;
  }
  out += source.slice(cursor, baseEnd);
  return out;
}

function isCallTo(node: any, baseName: string): boolean {
  if (node?.type !== 'CallExpression') return false;
  const c = node.callee;
  if (c?.type === 'Identifier') return c.name === baseName || c.name.startsWith(baseName + '$');
  if (c?.type === 'MemberExpression' && !c.computed && c.property?.type === 'Identifier') {
    return c.property.name === baseName;
  }
  return false;
}

/**
 * Extracts a Qwik-style 0-hydration QRL table and per-handler chunks from a compiled Octane
 * entry chunk (post-Rolldown, post-require-rewrite) paired with the baked `mockBn._root`.
 *
 * Returns `null` when the root component is not a statically extractable Octane universal plan
 * (in which case `--resumable` cleanly uses Phase 1's `chunks/app-main.hbc` wake stub).
 */
export function extractOctaneResumablePlan(
  entryCode: string,
  parseAst: (code: string) => any,
  bakedRoot: any,
  opts: { chunkPrefix?: string } = {},
): ResumableQrlPlan | null {
  if (!bakedRoot || !Array.isArray(bakedRoot.children) || bakedRoot.children.length === 0) return null;
  let ast: any;
  try {
    ast = parseAst(entryCode);
  } catch {
    return null;
  }

  // 1. Collect all `const <planVar> = universalPlan('native', <planLiteral>)` declarations.
  const plans = new Map<string, any>();
  const componentFns: { fn: any; name: string }[] = [];

  (function scan(node: any) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'VariableDeclarator' && node.id?.type === 'Identifier' && node.init) {
      if (isCallTo(node.init, 'universalPlan') && node.init.arguments.length >= 2) {
        const planLit = evalLiteralNode(node.init.arguments[1]);
        if (planLit.ok) plans.set(node.id.name, planLit.value);
      } else if (isCallTo(node.init, 'defineUniversalComponent') && node.init.arguments.length >= 2) {
        const fn = node.init.arguments[1];
        if (fn && (fn.type === 'FunctionExpression' || fn.type === 'ArrowFunctionExpression')) {
          componentFns.push({ fn, name: node.id.name });
        }
      }
    }
    for (const c of collectAstChildren(node)) scan(c);
  })(ast);

  // Only handle single-root-component apps/screens cleanly; multi-component hierarchies safely fall back to Phase 1.
  if (componentFns.length !== 1) return null;
  const rootComp = componentFns[0].fn;
  if ((rootComp.params?.length ?? 0) > 1) return null;
  if (rootComp.body?.type !== 'BlockStatement') return null;

  // 2. Parse the root component body: `useState` hooks, local const arrow/fn handlers, and final `return universalValue(planVar, [...])`.
  const stateSlots: { idx: number; varName: string; setterName: string; initial: any }[] = [];
  const stateByVar = new Map<string, number>();
  const setterToState = new Map<string, number>();
  const localFns = new Map<string, any>();
  let planVarName: string | null = null;
  let slotExprs: any[] | null = null;

  for (const stmt of rootComp.body.body) {
    if (stmt.type === 'VariableDeclaration') {
      for (const decl of stmt.declarations) {
        // const [x, setX] = useState(init, _h$...)
        if (
          decl.id?.type === 'ArrayPattern' &&
          decl.id.elements.length === 2 &&
          decl.id.elements[0]?.type === 'Identifier' &&
          decl.id.elements[1]?.type === 'Identifier' &&
          isCallTo(decl.init, 'useState') &&
          decl.init.arguments.length >= 1
        ) {
          const initLit = evalLiteralNode(decl.init.arguments[0]);
          if (!initLit.ok) return null;
          const idx = stateSlots.length;
          const varName = decl.id.elements[0].name;
          const setterName = decl.id.elements[1].name;
          stateSlots.push({ idx, varName, setterName, initial: initLit.value });
          stateByVar.set(varName, idx);
          setterToState.set(setterName, idx);
        } else if (
          decl.id?.type === 'Identifier' &&
          (decl.init?.type === 'ArrowFunctionExpression' || decl.init?.type === 'FunctionExpression')
        ) {
          localFns.set(decl.id.name, decl.init);
        } else {
          // Non-trivial hook or local computation -> fall back safely to Phase 1.
          return null;
        }
      }
    } else if (stmt.type === 'ReturnStatement' && isCallTo(stmt.argument, 'universalValue')) {
      const args = stmt.argument.arguments;
      if (args.length < 2 || args[0]?.type !== 'Identifier' || args[1]?.type !== 'ArrayExpression') {
        return null;
      }
      planVarName = args[0].name;
      slotExprs = args[1].elements;
    } else {
      return null;
    }
  }

  if (!planVarName || !slotExprs || stateSlots.length === 0) return null;
  const plan = plans.get(planVarName);
  if (!plan) return null;

  // Intl is available before app-main, including the shell's lazy JSI getters.
  // A binding supplied by the module or component still needs its original scope.
  let intlGlobals: Set<number> | undefined;
  function safeGlobal(ref: RefOccur) {
    if (ref.name !== 'Intl') return SAFE_GLOBALS.has(ref.name);
    intlGlobals ??= new Set(
      freeReferences(ast)
        .filter((r) => !r.member && r.name === 'Intl')
        .map((r) => r.node.start),
    );
    return intlGlobals.has(ref.start);
  }

  // 3. Walk `plan` in lockstep with `bakedNodes` (DFS pre-order) to map every binding & text slot to its exact BN2B baked index.
  const bakedNodes = flattenBakedNodes(bakedRoot);
  const eventBindings: { bakedIdx: number; eventType: string; slotIdx: number }[] = [];
  const propBindings: { bakedIdx: number; prop: 'text' | 'className'; slotIdx: number }[] = [];

  let cursor = 0;
  if (opts.chunkPrefix) {
    // ScreenStack wraps a launch visit in a viewport and a single page. Keep both
    // in the global frame indices, but match the route plan against their content.
    // A different shell must fall back to normal hydration.
    const [viewport, page] = bakedNodes;
    if (bakedRoot.children.length !== 1 || viewport.kind !== resolveTag('div') ||
        viewport.children.length !== 1 || page.kind !== resolveTag('div') ||
        viewport.handlers || page.handlers) return null;
    cursor = 2;
  }
  function matchPlanNode(pNode: any): boolean {
    if (!pNode || typeof pNode !== 'object') return false;
    if (pNode.kind === 'fragment') {
      for (const ch of pNode.children ?? []) {
        if (!matchPlanNode(ch)) return false;
      }
      return true;
    }
    if (pNode.kind !== 'host') return false;
    if (cursor >= bakedNodes.length) return false;
    const bakedIdx = cursor++;
    const bNode = bakedNodes[bakedIdx];
    let expectedTag: number;
    try {
      expectedTag = resolveTag(pNode.type);
    } catch {
      return false;
    }
    if (bNode.kind !== expectedTag) return false;

    for (const [bKey, sIdx] of pNode.bindings ?? []) {
      if (bKey === 'onClick' || bKey === 'onPress') {
        if ((bNode.handlers & 1) === 0) return false;
        eventBindings.push({ bakedIdx, eventType: 'press', slotIdx: sIdx });
      } else if (bKey === 'class' || bKey === 'className') {
        propBindings.push({ bakedIdx, prop: 'className', slotIdx: sIdx });
      }
    }

    const planChildren: any[] = pNode.children ?? [];
    // Single text or single dynamic slot child inside a text-bearing element (e.g., <p>{status}</p> or <button>Go</button>)
    if (planChildren.length === 1 && (planChildren[0].kind === 'text' || planChildren[0].kind === 'slot')) {
      const only = planChildren[0];
      // Check if signal-driver collapsed the text directly onto bNode (bNode.children.length === 0)
      // OR created a child #text node (bNode.children.length === 1 && bNode.children[0].kind === 1).
      if (bNode.children.length === 0 && (TEXT_TAG_IDS.has(bNode.kind) || bNode.text !== '')) {
        if (only.kind === 'slot') {
          propBindings.push({ bakedIdx, prop: 'text', slotIdx: only.slot });
        }
        return true;
      }
      if (bNode.children.length === 1 && bNode.children[0].kind === 1) {
        const textChildIdx = cursor++;
        if (only.kind === 'slot') {
          propBindings.push({ bakedIdx: textChildIdx, prop: 'text', slotIdx: only.slot });
        }
        return true;
      }
      return false;
    }

    // Multiple or nested element children
    for (const ch of planChildren) {
      if (ch.kind === 'host' || ch.kind === 'fragment') {
        if (!matchPlanNode(ch)) return false;
      } else if (ch.kind === 'text') {
        if (cursor >= bakedNodes.length || bakedNodes[cursor].kind !== 1) return false;
        cursor++;
      } else if (ch.kind === 'slot') {
        if (cursor >= bakedNodes.length || bakedNodes[cursor].kind !== 1) return false;
        propBindings.push({ bakedIdx: cursor, prop: 'text', slotIdx: ch.slot });
        cursor++;
      } else {
        // Structural control flow (@if / @switch / @for) -> cannot map statically; fall back to Phase 1.
        return false;
      }
    }
    return true;
  }

  if (!matchPlanNode(plan) || cursor !== bakedNodes.length) return null;
  if (eventBindings.length === 0) return null;

  // 4. Build reactive updaters for each state slot from `propBindings`.
  const updatersByState = new Map<number, string[]>();
  const escalatedStates = new Set<number>();

  for (const pb of propBindings) {
    const expr = slotExprs[pb.slotIdx];
    if (!expr) return null;
    const refs = collectFreeReferences(expr, new Set());
    const deps = new Set<number>();
    const edits: { start: number; end: number; text: string }[] = [];
    let pure = true;
    for (const r of refs) {
      if (stateByVar.has(r.name)) {
        const sIdx = stateByVar.get(r.name)!;
        deps.add(sIdx);
        edits.push({ start: r.start, end: r.end, text: `s[${sIdx}]` });
      } else if (!safeGlobal(r)) {
        pure = false;
      }
    }
    if (!pure) {
      for (const d of deps) escalatedStates.add(d);
      continue;
    }
    if (deps.size === 0) continue;
    const rewrittenExpr = applyRewrites(entryCode, expr.start, expr.end, edits);
    const fnCall =
      pb.prop === 'text'
        ? `function(s){var n=__bn.bakedNode(${pb.bakedIdx});if(n)__bn.text(n,String(${rewrittenExpr}));}`
        : `function(s){var n=__bn.bakedNode(${pb.bakedIdx});if(n)__bn.className(n,String(${rewrittenExpr}));}`;
    for (const d of deps) {
      const list = updatersByState.get(d) ?? [];
      list.push(fnCall);
      updatersByState.set(d, list);
    }
  }

  // 5. Extract all eligible event handlers and consolidate them with this screen's state + DOM
  // updaters into ONE per-screen QRL chunk (`chunks/qrl-screen[-<slug>]-<hash8>.hbc`).
  const handlers: { eventKey: string; code: string }[] = [];

  for (const eb of eventBindings) {
    let fnNode = slotExprs[eb.slotIdx];
    if (fnNode?.type === 'Identifier' && localFns.has(fnNode.name)) {
      fnNode = localFns.get(fnNode.name);
    }
    if (!fnNode || (fnNode.type !== 'ArrowFunctionExpression' && fnNode.type !== 'FunctionExpression')) {
      continue;
    }

    const refs = collectFreeReferences(fnNode, new Set());
    const edits: { start: number; end: number; text: string }[] = [];
    let extractable = true;

    for (const r of refs) {
      if (stateByVar.has(r.name)) {
        const sIdx = stateByVar.get(r.name)!;
        edits.push({ start: r.start, end: r.end, text: `__bnQ.g(${sIdx})` });
      } else if (setterToState.has(r.name)) {
        const sIdx = setterToState.get(r.name)!;
        if (escalatedStates.has(sIdx)) {
          extractable = false;
          break;
        }
        // Rewrite `setX` -> `__bnQ.f(idx)` (valid in every expression position, including callbacks).
        edits.push({ start: r.start, end: r.end, text: `__bnQ.f(${sIdx})` });
      } else if (!safeGlobal(r)) {
        extractable = false;
        break;
      }
    }

    if (!extractable) continue;

    const handlerCode = applyRewrites(entryCode, fnNode.start, fnNode.end, edits);
    const eventKey = `${eb.bakedIdx}:${eb.eventType}`;
    handlers.push({ eventKey, code: handlerCode });
  }

  if (handlers.length === 0) return null;

  handlers.sort((a, b) => (a.eventKey < b.eventKey ? -1 : a.eventKey > b.eventKey ? 1 : 0));

  const updaterEntries: string[] = [];
  for (const [sIdx, fns] of [...updatersByState.entries()].sort(([a], [b]) => a - b)) {
    updaterEntries.push(`${sIdx}:[${fns.join(',')}]`);
  }

  const initialStateJson = JSON.stringify(stateSlots.map((s) => s.initial));
  const updatersJs = `{${updaterEntries.join(',')}}`;
  const handlersJs = `{${handlers.map((h) => `${JSON.stringify(h.eventKey)}:(${h.code})`).join(',')}}`;
  const logicalId = opts.chunkPrefix ? `qrl-screen-${opts.chunkPrefix}` : 'qrl-screen';
  const code =
    `__bnChunk.d(${JSON.stringify(logicalId)},function(require,module,exports){` +
    `exports.default={st:${initialStateJson},upd:${updatersJs},h:${handlersJs}};` +
    `});\n//# sourceURL=chunks/${logicalId}.js\n`;
  const contentHash = createHash('sha256').update(code).digest('hex').slice(0, 8);
  const jsRel = `chunks/${logicalId}-${contentHash}.js`;
  const hbcRel = `chunks/${logicalId}-${contentHash}.hbc`;

  return {
    initialStateJson,
    updatersJs,
    handlers,
    chunk: { logicalId, id: hbcRel, jsRel, hbcRel, code },
    stateCount: stateSlots.length,
  };
}

/**
 * Generates the ultra-lightweight Qwik-style 0-hydration boot shell (`app.js` -> `app.hbc` ~2.5 KiB)
 * with single-eval per-screen QRL dispatch, logical-to-hashed chunk manifest, and automatic escalation to `app-main`.
 */
export function buildResumableQrlBootShell(
  lazyChunkRuntime: string,
  plan: ResumableQrlPlan,
  chunkMap: Record<string, string>,
  mainLogicalId = 'app-main',
  idleMs: number | null = null,
): string {
  const sortedMap = Object.fromEntries(
    Object.entries(chunkMap).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  const hasIdle = typeof idleMs === 'number' && idleMs > 0;
  const idleDecl = hasIdle ? ',it=0' : '';
  const idleClear = hasIdle ? 'if(it){if(typeof clearTimeout==="function")clearTimeout(it);it=0;}' : '';
  const idleSchedule = hasIdle ? `it=typeof setTimeout==="function"?setTimeout(wake,${idleMs}):0;` : '';
  return (
    lazyChunkRuntime +
    `__bnChunk.m(${JSON.stringify(sortedMap)});` +
    `(function(){` +
    `var qid=${JSON.stringify(plan.chunk.logicalId)};` +
    `var awake=false,qm=null${idleDecl};` +
    `function loadQm(){if(qm)return qm;var mod=__bnChunk.r(qid);qm=mod&&mod.default?mod.default:null;return qm;}` +
    `function wake(){if(awake)return;awake=true;${idleClear}if(qm)globalThis.__bnResumableState=qm.st;__bnChunk.r(${JSON.stringify(mainLogicalId)});}` +
    `globalThis.__bnWake=wake;` +
    `globalThis.__bnQ={` +
    `g:function(i){return qm?qm.st[i]:undefined;},` +
    `f:function(i){return function(v){return globalThis.__bnQ.s(i,v);};},` +
    `s:function(i,v){if(!qm){wake();return;}var nv=typeof v==="function"?v(qm.st[i]):v;if(Object.is(nv,qm.st[i]))return;qm.st[i]=nv;var list=qm.upd[i];if(list){for(var j=0;j<list.length;j++)list[j](qm.st);__bn.commit();}else{wake();}},` +
    `escalate:wake` +
    `};` +
    `if(globalThis.__bakeBaking||!globalThis.__bn||typeof globalThis.__bn.hasBakedTree!=="function"||!globalThis.__bn.hasBakedTree()){wake();return;}` +
    `var sd=function(k,t,p,e){` +
    `if(t==="resize"||t==="visualviewport")return 0;` +
    `if(!awake&&typeof globalThis.__bn.bakedNodeIndex==="function"){` +
    `var m=loadQm();` +
    `if(m){var idx=globalThis.__bn.bakedNodeIndex(k);var fn=idx>=0?m.h[idx+":"+t]:undefined;` +
    `if(typeof fn==="function"){fn(p,e);return 1;}}` +
    `}` +
    `wake();` +
    `return typeof globalThis.__bnDispatch==="function"&&globalThis.__bnDispatch!==sd?globalThis.__bnDispatch(k,t,p,e):0;` +
    `};` +
    `var ph=globalThis.__bnHostEvent;` +
    `var sh=function(n,p){` +
    `if(n==="__bakeVisibility"||n==="__bakeVisualViewport")return;` +
    `wake();` +
    `if(typeof globalThis.__bnHostEvent==="function"&&globalThis.__bnHostEvent!==sh)return globalThis.__bnHostEvent(n,p);` +
    `if(typeof ph==="function")return ph(n,p);` +
    `};` +
    `globalThis.__bnDispatch=sd;` +
    `globalThis.__bnHostEvent=sh;` +
    idleSchedule +
    `})();\n//# sourceURL=app.js\n`
  );
}

/**
 * Extracts `routePath -> logicalChunkId` from a compiled `createRouter` entry chunk
 * (post-require-rewrite, post-sync-route-lowering).
 */
export function extractRouteChunkMap(entryCode: string, parseAst: (code: string) => any): Map<string, string> {
  const out = new Map<string, string>();
  let ast: any;
  try {
    ast = parseAst(entryCode);
  } catch {
    return out;
  }

  const findRequireId = (node: any): string | null => {
    if (!node || typeof node !== 'object') return null;
    if (
      node.type === 'CallExpression' &&
      node.callee?.type === 'Identifier' &&
      node.callee.name === 'require' &&
      node.arguments?.length === 1 &&
      node.arguments[0]?.type === 'Literal' &&
      typeof node.arguments[0].value === 'string'
    ) {
      return node.arguments[0].value;
    }
    for (const c of collectAstChildren(node)) {
      const found = findRequireId(c);
      if (found) return found;
    }
    return null;
  };

  (function walk(node: any) {
    if (!node || typeof node !== 'object') return;
    if (
      isCallTo(node, 'route') &&
      node.arguments?.length >= 2 &&
      node.arguments[0]?.type === 'Literal' &&
      typeof node.arguments[0].value === 'string' &&
      node.arguments[1]?.type === 'ObjectExpression'
    ) {
      const routePath = node.arguments[0].value;
      for (const prop of node.arguments[1].properties ?? []) {
        const key =
          prop.type === 'Property' && !prop.computed
            ? prop.key?.type === 'Identifier'
              ? prop.key.name
              : prop.key?.type === 'Literal'
                ? String(prop.key.value)
                : null
            : null;
        if (key === '__bnLoad' || key === 'lazy') {
          const reqId = findRequireId(prop.value);
          if (reqId) out.set(routePath, reqId);
        }
      }
    }
    for (const c of collectAstChildren(node)) walk(c);
  })(ast);

  return out;
}

export interface MultiScreenQrlBundle {
  bootJs: string;
  extraChunks: { logicalId: string; jsRel: string; hbcRel: string; code: string }[];
  handlerCount: number;
}

/**
 * Builds an O(1)-size multi-screen Qwik-style 0-hydration boot shell (`app.hbc` ~4-5 KiB)
 * where each extractable route screen stores ONE consolidated QRL chunk
 * (`chunks/qrl-screen-<slug>-<hash8>.hbc`, ~1 KiB) containing its state, DOM updaters, and
 * extracted event handlers.
 * On first tap, ONLY the active screen's single QRL chunk is evaluated (1 `evalChunk` total) —
 * `vendor`, `app-main`, and all route screen chunks stay completely unloaded until an unhandled
 * or structural event escalates via `wake()`.
 */
export function buildMultiScreenResumableQrlBundle(
  lazyChunkRuntime: string,
  screenPlans: Map<string, ResumableQrlPlan>,
  defaultScreen: string,
  chunkMap: Record<string, string>,
  mainLogicalId = 'app-main',
  idleMs: number | null = null,
): MultiScreenQrlBundle {
  const extraChunks: { logicalId: string; jsRel: string; hbcRel: string; code: string }[] = [];
  const screenQrlMap: Record<string, string> = {};
  let handlerCount = 0;

  const sortedScreens = [...screenPlans.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [routePath, plan] of sortedScreens) {
    const qc = plan.chunk;
    chunkMap[qc.logicalId] = qc.hbcRel;
    screenQrlMap[routePath] = qc.logicalId;
    extraChunks.push({ logicalId: qc.logicalId, jsRel: qc.jsRel, hbcRel: qc.hbcRel, code: qc.code });
    handlerCount += plan.handlers.length;
  }

  const sortedMap = Object.fromEntries(
    Object.entries(chunkMap).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  const sortedScreenMap = Object.fromEntries(
    Object.entries(screenQrlMap).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  const hasIdle = typeof idleMs === 'number' && idleMs > 0;
  const idleDecl = hasIdle ? ',it=0' : '';
  const idleClear = hasIdle ? 'if(it){if(typeof clearTimeout==="function")clearTimeout(it);it=0;}' : '';
  const idleSchedule = hasIdle ? `it=typeof setTimeout==="function"?setTimeout(wake,${idleMs}):0;` : '';

  const bootJs =
    lazyChunkRuntime +
    `__bnChunk.m(${JSON.stringify(sortedMap)});` +
    `(function(){` +
    `var sm=${JSON.stringify(sortedScreenMap)};` +
    `var def=${JSON.stringify(defaultScreen)};` +
    `var awake=false,qm=null${idleDecl};` +
    `function loadQm(){if(qm)return qm;var scr=(typeof globalThis.__bnScreen==="string"&&globalThis.__bnScreen)||def;var id=sm[scr];if(!id)return null;var mod=__bnChunk.r(id);qm=mod&&mod.default?mod.default:null;return qm;}` +
    `function wake(){if(awake)return;awake=true;${idleClear}if(qm)globalThis.__bnResumableState=qm.st;__bnChunk.r(${JSON.stringify(mainLogicalId)});}` +
    `globalThis.__bnWake=wake;` +
    `globalThis.__bnQ={` +
    `g:function(i){return qm?qm.st[i]:undefined;},` +
    `f:function(i){return function(v){return globalThis.__bnQ.s(i,v);};},` +
    `s:function(i,v){if(!qm){wake();return;}var nv=typeof v==="function"?v(qm.st[i]):v;if(Object.is(nv,qm.st[i]))return;qm.st[i]=nv;var list=qm.upd[i];if(list){for(var j=0;j<list.length;j++)list[j](qm.st);__bn.commit();}else{wake();}},` +
    `escalate:wake` +
    `};` +
    `if(globalThis.__bakeBaking||!globalThis.__bn||typeof globalThis.__bn.hasBakedTree!=="function"||!globalThis.__bn.hasBakedTree()){wake();return;}` +
    `var sd=function(k,t,p,e){` +
    `if(t==="resize"||t==="visualviewport")return 0;` +
    `if(!awake&&typeof globalThis.__bn.bakedNodeIndex==="function"){` +
    `var m=loadQm();` +
    `if(m){var idx=globalThis.__bn.bakedNodeIndex(k);var fn=idx>=0?m.h[idx+":"+t]:undefined;` +
    `if(typeof fn==="function"){fn(p,e);return 1;}}` +
    `}` +
    `wake();` +
    `return typeof globalThis.__bnDispatch==="function"&&globalThis.__bnDispatch!==sd?globalThis.__bnDispatch(k,t,p,e):0;` +
    `};` +
    `var ph=globalThis.__bnHostEvent;` +
    `var sh=function(n,p){` +
    `if(n==="__bakeVisibility"||n==="__bakeVisualViewport")return;` +
    `wake();` +
    `if(typeof globalThis.__bnHostEvent==="function"&&globalThis.__bnHostEvent!==sh)return globalThis.__bnHostEvent(n,p);` +
    `if(typeof ph==="function")return ph(n,p);` +
    `};` +
    `globalThis.__bnDispatch=sd;` +
    `globalThis.__bnHostEvent=sh;` +
    idleSchedule +
    `})();\n//# sourceURL=app.js\n`;

  return { bootJs, extraChunks, handlerCount };
}
