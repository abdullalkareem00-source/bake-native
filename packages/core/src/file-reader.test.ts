import { expect, it, vi } from 'vitest';
import { installWebFetch } from './web-fetch.js';

function environment() {
  const g = {} as typeof globalThis;
  installWebFetch(g, null);
  return g;
}

it('reads a file snapshot as a data URL, an ArrayBuffer and UTF-8 text', async () => {
  const g = environment();
  const source = Uint8Array.of(99, 0, 255, 128, 10);
  const file = new g.File([source.subarray(1)], 'sample.bin', { type: 'APPLICATION/octet-stream', lastModified: 42 });
  source.fill(1);
  expect(file.lastModified).toBe(42);
  const reader = new g.FileReader();
  const read = (start: () => void) =>
    new Promise((resolve, reject) => {
      reader.onload = (event) => resolve(event.target!.result);
      reader.onerror = () => reject(reader.error);
      start();
      expect(reader.readyState).toBe(reader.LOADING);
    });
  expect(await read(() => reader.readAsDataURL(file))).toBe('data:application/octet-stream;base64,AP+ACg==');
  expect(await read(() => reader.readAsArrayBuffer(file))).toEqual(Uint8Array.of(0, 255, 128, 10).buffer);
  expect(await read(() => reader.readAsText(new g.Blob(['안녕'])))).toBe('안녕');
  expect(reader.readyState).toBe(reader.DONE);
});

it('aborting a read allows immediate reuse without delivering the old result', async () => {
  const g = environment();
  const reader = new g.FileReader();
  const events: string[] = [];
  for (const type of ['abort', 'load', 'loadend'] as const) reader.addEventListener(type, () => events.push(type));
  reader.readAsText(new g.Blob(['old']));
  expect(() => reader.readAsText(new g.Blob())).toThrow(/in progress/);
  reader.abort();
  expect(reader.error?.name).toBe('AbortError');
  await new Promise<void>((resolve) => {
    reader.onloadend = () => resolve();
    reader.readAsText(new g.Blob(['new']));
  });
  expect(reader.error).toBeNull();
  expect(reader.result).toBe('new');
  expect(events).toEqual(['abort', 'loadend', 'load', 'loadend']);
});

it('reports byte counts for a UTF-8 file and skips progress for a known empty file', async () => {
  const g = environment();
  const reader = new g.FileReader();
  const events: [string, number, number, boolean][] = [];
  for (const type of ['loadstart', 'progress', 'load', 'loadend'] as const) {
    reader.addEventListener(type, (e) => events.push([e.type, e.loaded, e.total, e.lengthComputable]));
  }
  for (const text of ['한글', '']) {
    await new Promise<void>((resolve) => {
      reader.onloadend = () => resolve();
      reader.readAsText(new g.File([text], 'sample.txt'));
    });
  }
  expect(events).toEqual([
    ['loadstart', 0, 6, true],
    ['progress', 6, 6, true],
    ['load', 6, 6, true],
    ['loadend', 6, 6, true],
    ['loadstart', 0, 0, true],
    ['load', 0, 0, true],
    ['loadend', 0, 0, true],
  ]);
});

it('reports exceptions from progress handlers without failing the read or skipping other listeners', async () => {
  const g = environment();
  g.console = { ...console, error: vi.fn() };
  const reader = new g.FileReader();
  const failed = new Error('progress handler failed');
  const throws = () => {
    throw failed;
  };
  const observed = vi.fn();
  reader.onprogress = throws;
  reader.addEventListener('progress', throws);
  reader.addEventListener('progress', observed);
  await new Promise<void>((resolve) => {
    reader.onloadend = () => resolve();
    reader.readAsText(new g.Blob(['ok']));
  });
  expect(reader.result).toBe('ok');
  expect(reader.error).toBeNull();
  expect(observed).toHaveBeenCalledOnce();
  expect(g.console.error).toHaveBeenCalledTimes(2);
  expect(g.console.error).toHaveBeenCalledWith(failed);
});
