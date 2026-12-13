import assert from 'node:assert/strict';
import { test } from 'vitest';
import { isSafeLinkUrl, parseInline, parseMarkdown } from '../native/enriched-markdown/parser';

test('parseMarkdown parses GFM headings, inline Korean bold/italic/strike/code/links, lists, quotes, tables, HR, and fences', () => {
  const md = [
    '# Heading 1',
    '## Heading 2',
    '',
    '내 응답이 실시간으로 나타나는 **스트리밍 기술 스택**과 *기울임*, ~~취소선~~, `code()`, [Docs](https://bake-native.com/docs).',
    '',
    '- [x] Done item',
    '- [ ] Todo item',
    '  - Nested ***bold italic***',
    '',
    '1. First',
    '2. Second',
    '',
    '> Quote **bold**',
    '',
    '| A | B |',
    '| --- | --- |',
    '| 1 | 2 |',
    '',
    '---',
    '',
    '```ts',
    'const x = 1;',
    '```',
  ].join('\n');

  const blocks = parseMarkdown(md);
  assert.deepEqual(
    blocks.map((b) => b.kind),
    ['heading', 'heading', 'paragraph', 'bulletList', 'orderedList', 'blockquote', 'table', 'thematicBreak', 'codeBlock'],
  );

  const para = blocks[2]!;
  assert.equal(para.kind, 'paragraph');
  if (para.kind === 'paragraph') {
    assert.ok(para.tokens.some((t) => t.kind === 'strong'));
    assert.ok(para.tokens.some((t) => t.kind === 'em'));
    assert.ok(para.tokens.some((t) => t.kind === 'strike'));
    assert.ok(para.tokens.some((t) => t.kind === 'code' && t.text === 'code()'));
    assert.ok(para.tokens.some((t) => t.kind === 'link' && t.url === 'https://bake-native.com/docs'));
  }

  const list = blocks[3]!;
  assert.equal(list.kind, 'bulletList');
  if (list.kind === 'bulletList') {
    assert.equal(list.items.length, 3);
    assert.equal(list.items[0]!.checked, true);
    assert.equal(list.items[1]!.checked, false);
    assert.equal(list.items[2]!.depth, 1);
  }
});

test('parseMarkdown & parseInline are streaming-safe on unclosed fences and unclosed emphasis', () => {
  const unclosed = '스트리밍 **미완성 굵게\n\n```ts\nconst streaming = true;';
  const blocks = parseMarkdown(unclosed);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0]!.kind, 'paragraph');
  assert.equal(blocks[1]!.kind, 'codeBlock');
  if (blocks[1]!.kind === 'codeBlock') {
    assert.equal(blocks[1]!.language, 'ts');
    assert.equal(blocks[1]!.code, 'const streaming = true;');
  }
  const inline = parseInline('**unclosed bold and `unclosed code');
  assert.equal(inline.length, 1);
  assert.equal(inline[0]!.kind, 'text');
});

test('isSafeLinkUrl allows https/http/mailto/tel/relative and rejects javascript:', () => {
  assert.equal(isSafeLinkUrl('https://bake-native.com'), true);
  assert.equal(isSafeLinkUrl('mailto:hi@bake-native.com'), true);
  assert.equal(isSafeLinkUrl('javascript:alert(1)'), false);
  assert.equal(isSafeLinkUrl('data:text/html,<script>'), false);
});
