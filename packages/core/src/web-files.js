// File and FormData share the native Blob implementation so multipart encoding
// can snapshot the entry list synchronously, including when constructing Request.
export function installWebFiles(g, define) {
  class File extends g.Blob {
    constructor(parts, name, options = {}) {
      super(parts, options);
      Object.defineProperties(this, {
        name: { value: String(name), enumerable: true },
        lastModified: {
          value: options.lastModified === undefined ? Date.now() : Math.trunc(Number(options.lastModified)),
          enumerable: true,
        },
      });
    }
  }
  Object.defineProperty(File.prototype, Symbol.toStringTag, { value: 'File' });
  define('File', File);

  function entry(value, filename) {
    if (!(value instanceof g.Blob)) {
      if (filename !== undefined) throw new TypeError('A filename requires a Blob');
      return String(value);
    }
    if (value instanceof g.File && filename === undefined) return value;
    return new g.File([value], filename === undefined ? 'blob' : filename, {
      type: value.type,
      lastModified: value.lastModified,
    });
  }

  const list = Symbol('entries');
  class FormData {
    constructor() {
      this[list] = [];
    }
    append(name, value, filename) {
      this[list].push([String(name), entry(value, filename)]);
    }
    set(name, value, filename) {
      name = String(name);
      const item = [name, entry(value, filename)];
      const index = this[list].findIndex(([key]) => key === name);
      if (index < 0) this[list].push(item);
      else {
        this[list][index] = item;
        this[list] = this[list].filter(([key], i) => i <= index || key !== name);
      }
    }
    delete(name) {
      name = String(name);
      this[list] = this[list].filter(([key]) => key !== name);
    }
    get(name) {
      name = String(name);
      return this[list].find(([key]) => key === name)?.[1] ?? null;
    }
    getAll(name) {
      name = String(name);
      return this[list].filter(([key]) => key === name).map(([, value]) => value);
    }
    has(name) {
      return this.get(name) !== null;
    }
    *entries() {
      for (let i = 0; i < this[list].length; i++) yield this[list][i].slice();
    }
    *keys() {
      for (const [key] of this) yield key;
    }
    *values() {
      for (const [, value] of this) yield value;
    }
    [Symbol.iterator]() {
      return this.entries();
    }
    forEach(fn, thisArg) {
      for (const [key, value] of this) fn.call(thisArg, value, key, this);
    }
  }
  Object.defineProperty(FormData.prototype, Symbol.toStringTag, { value: 'FormData' });
  define('FormData', FormData);
}

const crlf = (s) => s.replace(/\r\n|\r|\n/g, '\r\n');
const escapeParameter = (s) => s.replace(/\r/g, '%0D').replace(/\n/g, '%0A').replace(/"/g, '%22');

export function multipartBody(g, form) {
  const nonce = g.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  const boundary = '----BakeNative' + nonce;
  const parts = [];
  for (const [key, value] of form) {
    let header = `--${boundary}\r\nContent-Disposition: form-data; name="${escapeParameter(crlf(key))}"`;
    if (typeof value === 'string') {
      parts.push(header + '\r\n\r\n', crlf(value));
    } else {
      header += `; filename="${escapeParameter(value.name)}"\r\nContent-Type: ${value.type || 'application/octet-stream'}`;
      parts.push(header + '\r\n\r\n', value);
    }
    parts.push('\r\n');
  }
  parts.push(`--${boundary}--\r\n`);
  return { blob: new g.Blob(parts), type: 'multipart/form-data; boundary=' + boundary };
}
