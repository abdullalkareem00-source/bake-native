'use client';

import type { StudioSnapshot } from './types';

interface BakeWasmExports {
  memory: WebAssembly.Memory;
  wasm_alloc(size: number): number;
  wasm_dealloc(ptr: number, size: number): void;
  studio_create(): number;
  studio_destroy(session: number): void;
  studio_load_baked(session: number, bytesPtr: number, bytesLen: number, paramsPtr: number, paramsLen: number): number;
  studio_set_params(session: number, paramsPtr: number, paramsLen: number): number;
  studio_commit(
    session: number,
    width: number,
    height: number,
    dpr: number,
    darkMode: number,
    rtl: number,
    safeTop: number,
    safeRight: number,
    safeBottom: number,
    safeLeft: number,
  ): number;
  studio_set_scroll(session: number, nodeId: number, sx: number, sy: number): number;
  studio_get_snapshot_ptr(session: number): number;
  studio_get_snapshot_len(session: number): number;
  studio_get_error_ptr(session: number): number;
  studio_get_error_len(session: number): number;
}

export interface CommitOptions {
  width: number;
  height: number;
  dpr: number;
  darkMode: boolean;
  rtl: boolean;
  safeInsets: [number, number, number, number];
}

export type LoadBakedResult = { ok: true; loadMs: number } | { ok: false; code: number; message: string };

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

const FONT_STACK = "'Inter Variable', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

function createTextMeasurer() {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = canvas?.getContext('2d') ?? null;
  const cache = new Map<string, [number, number]>();

  const measureWidth = (text: string, fontSize: number, weight: number): number => {
    if (!text) return 0;
    if (ctx) {
      ctx.font = `${weight} ${fontSize}px ${FONT_STACK}`;
      return ctx.measureText(text).width;
    }
    // Fallback heuristic if canvas is unavailable
    let w = 0;
    for (const ch of text) {
      const cp = ch.codePointAt(0) ?? 0;
      w += fontSize * (cp >= 0x2e80 ? 1.0 : ch === ' ' ? 0.3 : 0.58);
    }
    return w;
  };

  const isBreakableCjk = (cp: number) =>
    (cp >= 0x2e80 && cp <= 0x9fff) || (cp >= 0xac00 && cp <= 0xd7af) || (cp >= 0xf900 && cp <= 0xfaff);

  const wrapParagraph = (para: string, maxW: number, fontSize: number, weight: number, out: string[]) => {
    if (!para) {
      out.push('');
      return;
    }
    if (measureWidth(para, fontSize, weight) <= maxW) {
      out.push(para);
      return;
    }
    // Tokenize at spaces, hyphens, and CJK boundaries
    const tokens: string[] = [];
    let buf = '';
    for (const ch of para) {
      const cp = ch.codePointAt(0) ?? 0;
      if (ch === ' ' || ch === '\t') {
        if (buf) {
          tokens.push(buf);
          buf = '';
        }
        tokens.push(ch);
      } else if (ch === '-') {
        buf += ch;
        tokens.push(buf);
        buf = '';
      } else if (isBreakableCjk(cp)) {
        if (buf) {
          tokens.push(buf);
          buf = '';
        }
        tokens.push(ch);
      } else {
        buf += ch;
      }
    }
    if (buf) tokens.push(buf);

    let line = '';
    for (const tok of tokens) {
      const candidate = line + tok;
      if (!line) {
        if (measureWidth(tok, fontSize, weight) <= maxW) {
          line = tok;
        } else {
          // Break an oversized token by character
          let chunk = '';
          for (const ch of tok) {
            if (chunk && measureWidth(chunk + ch, fontSize, weight) > maxW) {
              out.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          line = chunk;
        }
      } else if (measureWidth(candidate.trimEnd(), fontSize, weight) <= maxW) {
        line = candidate;
      } else {
        out.push(line.trimEnd());
        const trimmed = tok.trimStart();
        if (!trimmed) {
          line = '';
        } else if (measureWidth(trimmed, fontSize, weight) <= maxW) {
          line = trimmed;
        } else {
          let chunk = '';
          for (const ch of trimmed) {
            if (chunk && measureWidth(chunk + ch, fontSize, weight) > maxW) {
              out.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          line = chunk;
        }
      }
    }
    if (line.trimEnd()) out.push(line.trimEnd());
  };

  const measure = (
    text: string,
    fontSize: number,
    weight: number,
    maxLines: number,
    maxW: number,
  ): [number, number] => {
    const fs = Number.isFinite(fontSize) && fontSize > 0 ? fontSize : 16;
    const wt = Math.max(100, Math.min(900, Math.round(weight / 100) * 100 || 400));
    const lineH = Math.max(1, Math.ceil(fs * 1.25));
    if (!text) return [0, lineH];

    const limitW = Number.isFinite(maxW) && maxW > 0 ? maxW : Infinity;
    const key = `${fs}|${wt}|${maxLines}|${Number.isFinite(limitW) ? Math.round(limitW * 2) : 'inf'}|${text}`;
    const cached = cache.get(key);
    if (cached) return cached;

    const lines: string[] = [];
    const shouldWrap = Number.isFinite(limitW) && maxLines !== 1;
    for (const para of text.split('\n')) {
      if (shouldWrap) {
        wrapParagraph(para, limitW, fs, wt, lines);
      } else {
        lines.push(para);
      }
    }
    if (maxLines > 0 && lines.length > maxLines) {
      lines.length = maxLines;
    }

    let widest = 0;
    for (const l of lines) {
      const w = measureWidth(l, fs, wt);
      if (w > widest) widest = w;
    }
    const finalW =
      lines.length > 1 && Number.isFinite(limitW)
        ? limitW
        : Number.isFinite(limitW)
          ? Math.min(Math.ceil(widest + 2), limitW)
          : Math.ceil(widest + 2);
    const finalH = Math.max(1, lines.length) * lineH;
    const result: [number, number] = [finalW, finalH];

    if (cache.size > 4000) cache.clear();
    cache.set(key, result);
    return result;
  };

  return {
    measure,
    clear: () => cache.clear(),
  };
}

export class BakeWasmEngine {
  private exports: BakeWasmExports;
  private session: number;
  private disposed = false;
  private clearCacheFn: () => void;

  private constructor(exports: BakeWasmExports, clearCacheFn: () => void) {
    this.exports = exports;
    this.session = exports.studio_create();
    this.clearCacheFn = clearCacheFn;
  }

  clearTextCache() {
    this.clearCacheFn();
  }

  static async create(wasmUrl = '/studio/bake-core.wasm'): Promise<BakeWasmEngine> {
    const measurer = createTextMeasurer();
    let exportsRef: BakeWasmExports | null = null;

    const imports: WebAssembly.Imports = {
      env: {
        env_measure_text(
          ptr: number,
          len: number,
          fontSize: number,
          weight: number,
          maxLines: number,
          maxW: number,
          outWPtr: number,
          outHPtr: number,
        ) {
          if (!exportsRef) return;
          const mem = exportsRef.memory.buffer;
          const text = len > 0 ? textDecoder.decode(new Uint8Array(mem, ptr, len)) : '';
          const [w, h] = measurer.measure(text, fontSize, weight, maxLines, maxW);
          const view = new DataView(exportsRef.memory.buffer);
          view.setFloat32(outWPtr, w, true);
          view.setFloat32(outHPtr, h, true);
        },
      },
    };

    const res = await fetch(wasmUrl);
    if (!res.ok) {
      throw new Error(`Failed to fetch ${wasmUrl} (${res.status} ${res.statusText})`);
    }
    let instance: WebAssembly.Instance;
    try {
      const streamed = await WebAssembly.instantiateStreaming(res.clone(), imports);
      instance = streamed.instance;
    } catch {
      const bytes = await res.arrayBuffer();
      const loaded = await WebAssembly.instantiate(bytes, imports);
      instance = loaded.instance;
    }

    exportsRef = instance.exports as unknown as BakeWasmExports;
    return new BakeWasmEngine(exportsRef, measurer.clear);
  }

  private allocBytes(bytes: Uint8Array): [number, number] {
    if (bytes.byteLength === 0) return [0, 0];
    const ptr = this.exports.wasm_alloc(bytes.byteLength);
    new Uint8Array(this.exports.memory.buffer, ptr, bytes.byteLength).set(bytes);
    return [ptr, bytes.byteLength];
  }

  private freeBytes(ptr: number, len: number) {
    if (ptr !== 0 && len > 0) {
      this.exports.wasm_dealloc(ptr, len);
    }
  }

  private readError(): string {
    const ptr = this.exports.studio_get_error_ptr(this.session);
    const len = this.exports.studio_get_error_len(this.session);
    if (!ptr || !len) return 'Unknown error';
    return textDecoder.decode(new Uint8Array(this.exports.memory.buffer, ptr, len));
  }

  private readSnapshot(): StudioSnapshot {
    const ptr = this.exports.studio_get_snapshot_ptr(this.session);
    const len = this.exports.studio_get_snapshot_len(this.session);
    if (!ptr || !len) {
      throw new Error('WASM engine returned an empty snapshot');
    }
    const json = textDecoder.decode(new Uint8Array(this.exports.memory.buffer, ptr, len));
    return JSON.parse(json) as StudioSnapshot;
  }

  loadBaked(bytes: Uint8Array, paramsJson?: string): LoadBakedResult {
    const t0 = performance.now();
    const [bPtr, bLen] = this.allocBytes(bytes);
    const pBytes = paramsJson ? textEncoder.encode(paramsJson) : new Uint8Array(0);
    const [pPtr, pLen] = this.allocBytes(pBytes);
    try {
      const code = this.exports.studio_load_baked(this.session, bPtr, bLen, pPtr, pLen);
      if (code !== 0) {
        return { ok: false, code, message: this.readError() };
      }
      return { ok: true, loadMs: performance.now() - t0 };
    } finally {
      this.freeBytes(bPtr, bLen);
      this.freeBytes(pPtr, pLen);
    }
  }

  setParams(paramsJson: string): LoadBakedResult {
    const t0 = performance.now();
    const pBytes = paramsJson ? textEncoder.encode(paramsJson) : new Uint8Array(0);
    const [pPtr, pLen] = this.allocBytes(pBytes);
    try {
      const code = this.exports.studio_set_params(this.session, pPtr, pLen);
      if (code !== 0) {
        return { ok: false, code, message: this.readError() };
      }
      return { ok: true, loadMs: performance.now() - t0 };
    } finally {
      this.freeBytes(pPtr, pLen);
    }
  }

  commit(opts: CommitOptions): { snapshot: StudioSnapshot; commitMs: number } {
    const t0 = performance.now();
    const [st, sr, sb, sl] = opts.safeInsets;
    const code = this.exports.studio_commit(
      this.session,
      opts.width,
      opts.height,
      opts.dpr,
      opts.darkMode ? 1 : 0,
      opts.rtl ? 1 : 0,
      st,
      sr,
      sb,
      sl,
    );
    if (code !== 0) {
      throw new Error(this.readError());
    }
    const snapshot = this.readSnapshot();
    return { snapshot, commitMs: performance.now() - t0 };
  }

  setScroll(nodeId: number, sx: number, sy: number): StudioSnapshot {
    const code = this.exports.studio_set_scroll(this.session, nodeId, sx, sy);
    if (code !== 0) {
      throw new Error(this.readError());
    }
    return this.readSnapshot();
  }

  dispose() {
    if (!this.disposed) {
      this.disposed = true;
      this.exports.studio_destroy(this.session);
    }
  }
}
