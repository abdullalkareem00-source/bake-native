// execTool: every external tool bake runs gets a stdin that ends, drained output and a time limit.
import { test, onTestFinished } from 'vitest';
import assert from 'node:assert/strict';
import { ToolError, execTool, toolTimeout } from '../dist/internal.js';

const node = process.execPath;
// A fake tool that answers only once its stdin ends (as bake-css-lint does): with a pipe whose EOF
// never comes it would wait forever.
const echoLength = [
  '-e',
  "let n = 0; process.stdin.on('data', (d) => (n += d.length)); process.stdin.on('end', () => process.stdout.write(String(n)));",
];
const silent = ['-e', 'setInterval(() => {}, 1000)'];

test('input reaches the tool as a stdin that ends', () => {
  assert.equal(execTool(node, echoLength, { input: 'x'.repeat(3 << 20) }), String(3 << 20));
  assert.equal(execTool(node, echoLength, { input: Buffer.from('abc') }), '3');
});

test('without input stdin is closed, not inherited', () => {
  assert.equal(execTool(node, echoLength), '0');
});

test('a tool that never answers is killed at its limit with its name, arguments and elapsed time', () => {
  const t0 = Date.now();
  assert.throws(
    () => execTool(node, silent, { timeoutSec: 1 }),
    (e) => {
      assert.ok(e instanceof ToolError);
      assert.equal(e.timedOut, true);
      assert.equal(e.tool, 'node');
      assert.match(e.message, /^node did not finish within 1 s \(killed after \d+\.\d s\): .*setInterval/);
      assert.match(e.message, /BAKE_TOOL_TIMEOUT_NODE=<seconds>/);
      return true;
    },
  );
  assert.ok(Date.now() - t0 < 30_000);
});

test('the limit comes from BAKE_TOOL_TIMEOUT_<NAME>, then BAKE_TOOL_TIMEOUT, then the default', (t) => {
  const saved = { one: process.env.BAKE_TOOL_TIMEOUT_BAKE_CSS_LINT, all: process.env.BAKE_TOOL_TIMEOUT };
  onTestFinished(() => {
    for (const [k, v] of [
      ['BAKE_TOOL_TIMEOUT_BAKE_CSS_LINT', saved.one],
      ['BAKE_TOOL_TIMEOUT', saved.all],
    ])
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
  });
  delete process.env.BAKE_TOOL_TIMEOUT_BAKE_CSS_LINT;
  delete process.env.BAKE_TOOL_TIMEOUT;
  assert.equal(toolTimeout('bake-css-lint'), 300);
  process.env.BAKE_TOOL_TIMEOUT = '42';
  assert.equal(toolTimeout('bake-css-lint'), 42);
  process.env.BAKE_TOOL_TIMEOUT_BAKE_CSS_LINT = '0';
  assert.equal(toolTimeout('bake-css-lint'), 0);
  process.env.BAKE_TOOL_TIMEOUT_BAKE_CSS_LINT = 'soon';
  assert.throws(() => toolTimeout('bake-css-lint'), /BAKE_TOOL_TIMEOUT_BAKE_CSS_LINT=soon/);
});

test('the environment limit applies to a real call', (t) => {
  const saved = process.env.BAKE_TOOL_TIMEOUT_NODE;
  onTestFinished(() =>
    saved === undefined ? delete process.env.BAKE_TOOL_TIMEOUT_NODE : (process.env.BAKE_TOOL_TIMEOUT_NODE = saved),
  );
  process.env.BAKE_TOOL_TIMEOUT_NODE = '1';
  assert.throws(
    () => execTool(node, silent),
    (e) => e.timedOut === true,
  );
});

test('a failing tool reports its exit status and stderr', () => {
  assert.throws(
    () => execTool(node, ['-e', "process.stderr.write('bad css'); process.exit(3)"]),
    (e) => {
      assert.ok(e instanceof ToolError);
      assert.equal(e.status, 3);
      assert.equal(e.stderr, 'bad css');
      assert.match(e.message, /node exited with 3 .*\nbad css$/s);
      return true;
    },
  );
});

test('output beyond maxBuffer is an error, not a stall', () => {
  assert.throws(
    () => execTool(node, ['-e', "process.stdout.write('y'.repeat(1 << 20))"], { maxBuffer: 1024 }),
    /wrote more than 1024 bytes/,
  );
});
