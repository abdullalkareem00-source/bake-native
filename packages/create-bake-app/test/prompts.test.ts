import assert from 'node:assert/strict';
import { CANCEL_SYMBOL, multiselect, select, text } from '@clack/prompts';
import { test, vi } from 'vitest';
import { platforms, projectName, renderer, template } from '../src/prompts.ts';

vi.mock('@clack/prompts', async (load) => ({
  ...(await load<typeof import('@clack/prompts')>()),
  text: vi.fn(),
  select: vi.fn(),
  multiselect: vi.fn(),
}));

test('the wizard validates names, preserves the defaults and orders the selected platforms', async () => {
  vi.mocked(text).mockImplementationOnce(async ({ validate, defaultValue }) => {
    assert.ok(typeof validate === 'function');
    assert.equal(typeof validate('Bad Name'), 'string');
    assert.equal(validate('my-app'), undefined);
    return defaultValue!;
  });
  vi.mocked(select).mockImplementation(async ({ initialValue }) => initialValue);
  vi.mocked(multiselect).mockImplementationOnce(async ({ required, initialValues }) => {
    assert.equal(required, true);
    assert.deepEqual(initialValues, ['web', 'ios', 'android', 'mac', 'windows']);
    return ['android', 'web'];
  });
  assert.equal(await projectName(), 'my-bake-app');
  assert.equal(await template(), 'blank');
  assert.equal(await renderer(), 'react');
  assert.deepEqual(await platforms(), ['web', 'android']);
});

test('canceling a prompt interrupts scaffolding', async () => {
  vi.mocked(multiselect).mockResolvedValueOnce(CANCEL_SYMBOL);
  await assert.rejects(platforms(), /Cancelled/);
});
