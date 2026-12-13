export function installFileReader(g, define, bytesToLatin1) {
  const state = Symbol('reader');
  function fire(reader, type, loaded = 0, total) {
    const event = {
      type,
      target: reader,
      currentTarget: reader,
      loaded,
      total: total ?? 0,
      lengthComputable: total !== undefined,
    };
    function notify(listener) {
      try {
        listener.call(reader, event);
      } catch (error) {
        g.console?.error?.(error);
      }
    }
    const listeners = reader[state].listeners.get(type);
    const handler = reader['on' + type];
    if (handler) notify(handler);
    if (listeners) {
      for (const [listener, once] of [...listeners]) {
        if (once) listeners.delete(listener);
        notify(listener);
      }
    }
  }
  function read(reader, blob, convert) {
    const s = reader[state];
    if (s.active) throw new g.DOMException('A read is already in progress', 'InvalidStateError');
    if (!(blob instanceof g.Blob)) throw new TypeError('Expected a Blob');
    const token = {};
    s.active = token;
    s.readyState = 1;
    s.result = s.error = null;
    Promise.resolve().then(async () => {
      if (s.active !== token) return;
      fire(reader, 'loadstart', 0, blob.size);
      if (s.active !== token) return;
      try {
        const result = await convert(blob);
        if (s.active !== token) return;
        if (blob.size) fire(reader, 'progress', blob.size, blob.size);
        if (s.active !== token) return;
        s.result = result;
      } catch (err) {
        if (s.active !== token) return;
        s.error = err;
      }
      s.active = null;
      s.readyState = 2;
      fire(reader, s.error ? 'error' : 'load', s.error ? 0 : blob.size, blob.size);
      if (!s.active) fire(reader, 'loadend', s.error ? 0 : blob.size, blob.size);
    });
  }
  class FileReader {
    constructor() {
      this.onloadstart = this.onprogress = this.onload = this.onerror = this.onabort = this.onloadend = null;
      this[state] = { readyState: 0, result: null, error: null, listeners: new Map() };
    }
    get readyState() {
      return this[state].readyState;
    }
    get result() {
      return this[state].result;
    }
    get error() {
      return this[state].error;
    }
    readAsArrayBuffer(blob) {
      read(this, blob, (b) => b.arrayBuffer());
    }
    readAsText(blob, encoding) {
      read(this, blob, async (b) => new g.TextDecoder(encoding).decode(await b.arrayBuffer()));
    }
    readAsDataURL(blob) {
      read(
        this,
        blob,
        async (b) =>
          'data:' +
          (b.type || 'application/octet-stream') +
          ';base64,' +
          btoa(bytesToLatin1(new Uint8Array(await b.arrayBuffer()))),
      );
    }
    readAsBinaryString(blob) {
      read(this, blob, async (b) => bytesToLatin1(new Uint8Array(await b.arrayBuffer())));
    }
    abort() {
      const s = this[state];
      s.result = null;
      if (!s.active) return;
      s.active = null;
      s.readyState = 2;
      s.error = new g.DOMException('The read was aborted.', 'AbortError');
      fire(this, 'abort');
      if (!s.active) fire(this, 'loadend');
    }
    addEventListener(type, listener, options) {
      if (!listener) return;
      const listeners = this[state].listeners;
      if (!listeners.has(type)) listeners.set(type, new Map());
      listeners.get(type).set(listener, !!options?.once);
    }
    removeEventListener(type, listener) {
      this[state].listeners.get(type)?.delete(listener);
    }
  }
  for (const target of [FileReader, FileReader.prototype]) {
    Object.assign(target, { EMPTY: 0, LOADING: 1, DONE: 2 });
  }
  define('FileReader', FileReader);
}
