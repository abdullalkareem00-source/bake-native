// Web networking on the native targets: fetch, Request, Response, Headers,
// AbortController / AbortSignal, DOMException, Blob / File / FormData / FileReader, URL / URLSearchParams and (where the engine
// lacks them) TextEncoder / TextDecoder. One implementation for every native target; only the
// byte transport differs per platform (native/rust/crates/bake-runtime/src/net.rs).
//
//   JS -> core:  post('net', {op:'fetch', id, method, url, headers:[[k, v]...], body})
//                post('net', {op:'abort', id})
//   core -> JS:  __bakeNet(id, {type:'head', status, statusText, headers, url, redirected, body?})
//                __bakeNet(id, {type:'body', body}) | __bakeNet(id, {type:'error', message})
//   bodies:      {text} (UTF-8 text) or {latin1} (one char per byte)
//
// Web-identical errors: a network error rejects with TypeError, an abort with the signal's
// reason (DOMException AbortError by default), AbortSignal.timeout with DOMException
// TimeoutError. Results arrive on the JS thread; main never waits for the network.
// Fail closed: ReadableStream bodies (`response.body`, stream request bodies),
// `redirect: 'manual'` and non-http(s) schemes throw instead of behaving differently.
//
// host-runtime.js installs these globals before the app runs. Signal hosts replace the
// legacy fetch transport with the JSI byte stream in signal-fetch.js.
import { installWebFiles, multipartBody } from './web-files.js';
import { installFileReader } from './file-reader.js';
import { installDOMException } from './dom-exception.js';

const S = Symbol('bake.internal');
const UNSUPPORTED = (what) => new TypeError(`${what} is not supported on native targets yet`);

// ------------------------------------------------------------------ text

function utf8Encode(str) {
  str = String(str);
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
      const d = str.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
        i++;
      } else c = 0xfffd;
    } else if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(out);
}

// The WHATWG UTF-8 decoder: one U+FFFD per maximal invalid subsequence.
function utf8Decode(bytes, fatal, state = null, flush = true) {
  let out = '';
  const chunk = [];
  const emit = (cp) => {
    if (cp <= 0xffff) chunk.push(cp);
    else {
      cp -= 0x10000;
      chunk.push(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
    if (chunk.length >= 4096) {
      out += String.fromCharCode.apply(null, chunk);
      chunk.length = 0;
    }
  };
  const bad = () => {
    if (fatal) throw new TypeError('The encoded data was not valid for encoding utf-8');
    emit(0xfffd);
  };
  let cp = state ? state.cp : 0,
    needed = state ? state.needed : 0,
    seen = state ? state.seen : 0,
    lower = state ? state.lower : 0x80,
    upper = state ? state.upper : 0xbf;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (needed === 0) {
      if (b <= 0x7f) emit(b);
      else if (b >= 0xc2 && b <= 0xdf) {
        needed = 1;
        cp = b & 0x1f;
      } else if (b >= 0xe0 && b <= 0xef) {
        if (b === 0xe0) lower = 0xa0;
        if (b === 0xed) upper = 0x9f;
        needed = 2;
        cp = b & 0xf;
      } else if (b >= 0xf0 && b <= 0xf4) {
        if (b === 0xf0) lower = 0x90;
        if (b === 0xf4) upper = 0x8f;
        needed = 3;
        cp = b & 7;
      } else bad();
      continue;
    }
    if (b < lower || b > upper) {
      cp = needed = seen = 0;
      lower = 0x80;
      upper = 0xbf;
      bad();
      i--; // the byte starts over
      continue;
    }
    lower = 0x80;
    upper = 0xbf;
    cp = (cp << 6) | (b & 0x3f);
    if (++seen === needed) {
      emit(cp);
      cp = needed = seen = 0;
    }
  }
  if (flush) {
    if (needed) {
      cp = needed = seen = 0;
      lower = 0x80;
      upper = 0xbf;
      bad();
    }
  }
  if (state) {
    state.cp = cp;
    state.needed = needed;
    state.seen = seen;
    state.lower = lower;
    state.upper = upper;
  }
  return out + String.fromCharCode.apply(null, chunk);
}

function bytesOf(input) {
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  throw new TypeError('The provided value is not of type (ArrayBuffer or ArrayBufferView)');
}

class TextEncoderPolyfill {
  get encoding() {
    return 'utf-8';
  }
  encode(input = '') {
    return utf8Encode(input);
  }
}

class TextDecoderPolyfill {
  constructor(label = 'utf-8', options = {}) {
    const l = String(label).trim().toLowerCase();
    if (l !== 'utf-8' && l !== 'utf8' && l !== 'unicode-1-1-utf-8')
      throw new RangeError(`The encoding label provided ('${label}') is invalid.`);
    this[S] = {
      fatal: !!options.fatal,
      ignoreBOM: !!options.ignoreBOM,
      bomChecked: false,
      cp: 0,
      needed: 0,
      seen: 0,
      lower: 0x80,
      upper: 0xbf,
    };
  }
  get encoding() {
    return 'utf-8';
  }
  get fatal() {
    return this[S].fatal;
  }
  get ignoreBOM() {
    return this[S].ignoreBOM;
  }
  decode(input, options) {
    const st = this[S];
    const stream = Boolean(options && options.stream);
    let b = input === undefined ? new Uint8Array(0) : bytesOf(input);
    if (!st.bomChecked && b.length > 0) {
      st.bomChecked = true;
      if (!st.ignoreBOM && b.length >= 3 && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) {
        b = b.subarray(3);
      }
    }
    const text = utf8Decode(b, st.fatal, st, !stream);
    if (!stream) {
      st.bomChecked = false;
      st.cp = st.needed = st.seen = 0;
      st.lower = 0x80;
      st.upper = 0xbf;
    }
    return text;
  }
}

// One char per byte: the body form the Hermes bridge can carry both ways.
function latin1ToBytes(s) {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}
function bytesToLatin1(b) {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192));
  return s;
}

function extractBody(g, init) {
  if (init == null) return { body: null, type: null };
  if (typeof init === 'string') return { body: { text: init }, type: 'text/plain;charset=UTF-8' };
  if (init instanceof g.URLSearchParams)
    return { body: { text: init.toString() }, type: 'application/x-www-form-urlencoded;charset=UTF-8' };
  if (init instanceof g.Blob) return { body: { bytes: blobBytes(init) }, type: init.type || null };
  if (init instanceof ArrayBuffer || ArrayBuffer.isView(init))
    return { body: { bytes: bytesOf(init).slice() }, type: null };
  if (init instanceof g.FormData) {
    const { blob, type } = multipartBody(g, init);
    return { body: { bytes: blobBytes(blob) }, type };
  }
  if (typeof init.getReader === 'function' || typeof init[Symbol.asyncIterator] === 'function')
    throw UNSUPPORTED('A ReadableStream body');
  return { body: { text: String(init) }, type: 'text/plain;charset=UTF-8' };
}

// Signal hosts use the same body snapshots as Request and Response, without the legacy JSON wire format.
export function signalRequestBody(g, input, init, headers, method) {
  const request = input instanceof g.Request && init.body == null ? input[S] : null;
  if ((method === 'GET' || method === 'HEAD') && (init.body != null || request?.body)) {
    throw new TypeError('Request with GET/HEAD method cannot have body.');
  }
  let body;
  if (request) {
    if (request.used) throw new TypeError('Request body has already been read');
    body = request.body;
    if (body) request.used = true;
  } else {
    const extracted = extractBody(g, init.body);
    body = extracted.body;
    if (extracted.type && !('content-type' in headers)) {
      headers['content-type'] = extracted.type;
    }
  }
  return body?.bytes ?? body?.text ?? '';
}

// ------------------------------------------------------------------ install

// The JSI transport snapshots bytes synchronously, including File (a Blob subclass).
export function blobBytes(blob) {
  return blob[S].bytes;
}

export function installWebFetch(g, post) {
  const define = (name, value) => {
    if (typeof g[name] === 'undefined')
      Object.defineProperty(g, name, { value, writable: true, configurable: true, enumerable: false });
  };
  define('TextEncoder', TextEncoderPolyfill);
  define('TextDecoder', TextDecoderPolyfill);
  const DOMException = installDOMException(g);
  const encoder = new g.TextEncoder();
  const decoder = new g.TextDecoder();
  const setTimeout = (fn, ms) => g.setTimeout(fn, ms);

  // ---------------------------------------------------------------- AbortSignal

  const KEY = Symbol('AbortSignal');
  class AbortSignal {
    constructor(key) {
      if (key !== KEY) throw new TypeError('Illegal constructor');
      this[S] = { aborted: false, reason: undefined, listeners: [], algorithms: new Set(), onabort: null };
    }
    get aborted() {
      return this[S].aborted;
    }
    get reason() {
      return this[S].reason;
    }
    get onabort() {
      return this[S].onabort;
    }
    set onabort(fn) {
      this[S].onabort = typeof fn === 'function' ? fn : null;
    }
    throwIfAborted() {
      if (this[S].aborted) throw this[S].reason;
    }
    addEventListener(type, listener, options) {
      if (type !== 'abort' || listener == null) return;
      const once = typeof options === 'object' && options !== null && !!options.once;
      const s = this[S];
      if (!s.listeners.some((l) => l.fn === listener)) s.listeners.push({ fn: listener, once });
    }
    removeEventListener(type, listener) {
      if (type !== 'abort') return;
      const s = this[S];
      s.listeners = s.listeners.filter((l) => l.fn !== listener);
    }
    dispatchEvent(event) {
      const s = this[S];
      const call = (fn) => {
        try {
          if (typeof fn === 'function') fn.call(this, event);
          else if (fn && typeof fn.handleEvent === 'function') fn.handleEvent(event);
        } catch (e) {
          if (g.console) g.console.error(e && e.stack ? e.stack : String(e));
        }
      };
      if (event.type === 'abort' && s.onabort) call(s.onabort);
      for (const l of s.listeners.slice()) {
        if (event.type !== 'abort') continue;
        if (l.once) this.removeEventListener('abort', l.fn);
        call(l.fn);
      }
      return true;
    }
    static abort(reason) {
      const s = new AbortSignal(KEY);
      signalAbort(s, reason);
      return s;
    }
    static timeout(ms) {
      ms = Number(ms);
      if (!(ms >= 0) || ms > Number.MAX_SAFE_INTEGER)
        throw new TypeError(
          "Failed to execute 'timeout' on 'AbortSignal': Value is outside the 'unsigned long long' value range.",
        );
      const s = new AbortSignal(KEY);
      setTimeout(() => signalAbort(s, new DOMException('signal timed out', 'TimeoutError')), ms);
      return s;
    }
    static any(signals) {
      const s = new AbortSignal(KEY);
      const list = Array.from(signals);
      for (const t of list) {
        if (!(t instanceof AbortSignal))
          throw new TypeError("Failed to execute 'any' on 'AbortSignal': Failed to convert value to 'AbortSignal'.");
        if (t.aborted) {
          signalAbort(s, t.reason);
          return s;
        }
      }
      for (const t of list) t[S].algorithms.add(() => signalAbort(s, t.reason));
      return s;
    }
  }
  Object.defineProperty(AbortSignal.prototype, Symbol.toStringTag, { value: 'AbortSignal' });

  function signalAbort(signal, reason) {
    const s = signal[S];
    if (s.aborted) return;
    s.aborted = true;
    s.reason = reason === undefined ? new DOMException('signal is aborted without reason', 'AbortError') : reason;
    const algorithms = [...s.algorithms];
    s.algorithms.clear();
    for (const run of algorithms) run();
    signal.dispatchEvent({
      type: 'abort',
      target: signal,
      currentTarget: signal,
      bubbles: false,
      cancelable: false,
      isTrusted: true,
      defaultPrevented: false,
    });
  }

  class AbortController {
    constructor() {
      this[S] = new AbortSignal(KEY);
    }
    get signal() {
      return this[S];
    }
    abort(reason) {
      signalAbort(this[S], reason);
    }
  }
  Object.defineProperty(AbortController.prototype, Symbol.toStringTag, { value: 'AbortController' });

  // ---------------------------------------------------------------- URLSearchParams

  const FORM_SAFE = /[A-Za-z0-9*\-._]/;
  // A URL's searchParams writes the query back (URL sets update).
  const noUpdate = () => {};
  function formEncode(s) {
    let out = '';
    for (const b of encoder.encode(String(s))) {
      const c = String.fromCharCode(b);
      if (b === 0x20) out += '+';
      else if (b < 0x80 && FORM_SAFE.test(c)) out += c;
      else out += '%' + (b < 16 ? '0' : '') + b.toString(16).toUpperCase();
    }
    return out;
  }
  function percentDecode(s) {
    if (s.indexOf('%') < 0) return s;
    const bytes = encoder.encode(s);
    const out = [];
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i];
      if (b === 0x25 && i + 2 < bytes.length) {
        const h = String.fromCharCode(bytes[i + 1], bytes[i + 2]);
        if (/^[0-9a-fA-F]{2}$/.test(h)) {
          out.push(parseInt(h, 16));
          i += 2;
          continue;
        }
      }
      out.push(b);
    }
    return utf8Decode(new Uint8Array(out), false);
  }
  function parseForm(s) {
    const list = [];
    for (const part of s.split('&')) {
      if (part === '') continue;
      const eq = part.indexOf('=');
      const name = eq < 0 ? part : part.slice(0, eq);
      const value = eq < 0 ? '' : part.slice(eq + 1);
      list.push([percentDecode(name.replace(/\+/g, ' ')), percentDecode(value.replace(/\+/g, ' '))]);
    }
    return list;
  }
  const usv = (v) =>
    String(v).replace(/[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g, (m) =>
      m.replace(/[\ud800-\udfff]/, '\ufffd'),
    );

  class URLSearchParams {
    constructor(init = '') {
      this[S] = { list: [], update: noUpdate };
      if (init instanceof URLSearchParams) this[S].list = init[S].list.map((p) => p.slice());
      else if (init !== null && typeof init === 'object' && typeof init[Symbol.iterator] === 'function') {
        for (const pair of init) {
          const p = Array.from(pair);
          if (p.length !== 2)
            throw new TypeError(
              "Failed to construct 'URLSearchParams': Sequence initializer must only contain pair elements",
            );
          this[S].list.push([usv(p[0]), usv(p[1])]);
        }
      } else if (init !== null && typeof init === 'object') {
        for (const k of Object.keys(init)) this[S].list.push([usv(k), usv(init[k])]);
      } else {
        let s = usv(init);
        if (s[0] === '?') s = s.slice(1);
        this[S].list = parseForm(s);
      }
    }
    get size() {
      return this[S].list.length;
    }
    append(name, value) {
      this[S].list.push([usv(name), usv(value)]);
      this[S].update();
    }
    delete(name, value) {
      name = usv(name);
      this[S].list = this[S].list.filter(([n, v]) => n !== name || (value !== undefined && v !== usv(value)));
      this[S].update();
    }
    get(name) {
      name = usv(name);
      const p = this[S].list.find(([n]) => n === name);
      return p ? p[1] : null;
    }
    getAll(name) {
      name = usv(name);
      return this[S].list.filter(([n]) => n === name).map((p) => p[1]);
    }
    has(name, value) {
      name = usv(name);
      return this[S].list.some(([n, v]) => n === name && (value === undefined || v === usv(value)));
    }
    set(name, value) {
      name = usv(name);
      value = usv(value);
      const list = this[S].list;
      const i = list.findIndex(([n]) => n === name);
      if (i < 0) list.push([name, value]);
      else {
        list[i][1] = value;
        this[S].list = list.filter(([n], j) => j <= i || n !== name);
      }
      this[S].update();
    }
    sort() {
      // Stable, by UTF-16 code units.
      this[S].list = this[S].list
        .map((p, i) => [p, i])
        .sort((a, b) => (a[0][0] < b[0][0] ? -1 : a[0][0] > b[0][0] ? 1 : a[1] - b[1]))
        .map((x) => x[0]);
      this[S].update();
    }
    forEach(fn, thisArg) {
      for (const [n, v] of this[S].list.slice()) fn.call(thisArg, v, n, this);
    }
    *entries() {
      for (const p of this[S].list) yield [p[0], p[1]];
    }
    *keys() {
      for (const p of this[S].list) yield p[0];
    }
    *values() {
      for (const p of this[S].list) yield p[1];
    }
    [Symbol.iterator]() {
      return this.entries();
    }
    toString() {
      return this[S].list.map(([n, v]) => formEncode(n) + '=' + formEncode(v)).join('&');
    }
  }
  Object.defineProperty(URLSearchParams.prototype, Symbol.toStringTag, { value: 'URLSearchParams' });

  // ---------------------------------------------------------------- URL

  const SPECIAL = { 'http:': '80', 'https:': '443', 'ws:': '80', 'wss:': '443', 'ftp:': '21', 'file:': '' };
  const hex = (b) => '%' + (b < 16 ? '0' : '') + b.toString(16).toUpperCase();
  function encodeSet(s, extra) {
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const c = s.charCodeAt(i);
      if (c >= 0x21 && c <= 0x7e && extra.indexOf(ch) < 0) out += ch;
      else if (c < 0x80) out += hex(c);
      else {
        let cp = ch;
        if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
          cp += s[i + 1];
          i++;
        }
        for (const b of encoder.encode(cp)) out += hex(b);
      }
    }
    return out;
  }
  // Opaque paths (mailto:, data:): only C0 controls and non-ASCII are encoded.
  const encodeC0 = (s) => s.replace(/[\x00-\x1f\x7f-\uffff]+/g, (m) => encodeSet(m, ''));
  // WHATWG percent-encode sets (the code points above 0x20 they add).
  const FRAGMENT_SET = ' "<>`';
  const QUERY_SET = ' "#<>';
  const SPECIAL_QUERY_SET = QUERY_SET + "'";
  const PATH_SET = QUERY_SET + '?^`{}';
  const USERINFO_SET = PATH_SET + '/:;=@[\\]|';
  const encPath = (s) => encodeSet(s, PATH_SET).replace(/%25(?=[0-9A-Fa-f]{2})/g, '%');
  const keepEscapes = (s) => s.replace(/%25(?=[0-9A-Fa-f]{2})/g, '%');

  function parseHost(input, special) {
    if (input[0] === '[') {
      if (input[input.length - 1] !== ']' || !/^\[[0-9a-fA-F:.]+\]$/.test(input)) throw null;
      return input.toLowerCase();
    }
    if (!special) {
      if (/[\0\t\n\r #/<>?@[\\\]^|]/.test(input)) throw null;
      return encodeSet(input, ' "<>`');
    }
    const host = percentDecode(input).toLowerCase();
    if (host === '') throw null;
    // Internationalized names need IDNA (punycode): fail closed rather than send a wrong host.
    if (/[^\x00-\x7f]/.test(host))
      throw new TypeError(
        `Failed to construct 'URL': Invalid URL (non-ASCII host names are not supported on native targets yet)`,
      );
    if (/[\0\t\n\r #%/:<>?@[\\\]^|]/.test(host)) throw null;
    // IPv4 in decimal / hex / octal parts.
    const parts = host.split('.');
    if (parts[parts.length - 1] === '') parts.pop();
    if (parts.length && /^(0x[0-9a-f]*|\d+)$/.test(parts[parts.length - 1])) {
      if (parts.length > 4) throw null;
      const nums = parts.map((p) => {
        if (/^0x[0-9a-f]*$/.test(p)) return p.length === 2 ? 0 : parseInt(p.slice(2), 16);
        if (/^0[0-7]+$/.test(p)) return parseInt(p.slice(1), 8);
        if (/^\d+$/.test(p) && !/^0\d/.test(p)) return parseInt(p, 10);
        throw null;
      });
      const last = nums.pop();
      if (nums.some((n) => n > 255) || last >= 256 ** (4 - nums.length)) throw null;
      let v = last;
      nums.forEach((n, i) => {
        v += n * 256 ** (3 - i);
      });
      return [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].join('.');
    }
    return host;
  }

  // Resolves `.` and `..` segments; a trailing one leaves an empty last segment (`/a/`).
  function normalizePath(segments) {
    const out = [];
    segments.forEach((seg, i) => {
      const s = seg.toLowerCase();
      const last = i === segments.length - 1;
      if (s === '..' || s === '.%2e' || s === '%2e.' || s === '%2e%2e') {
        if (out.length) out.pop();
        if (last) out.push('');
      } else if (s === '.' || s === '%2e') {
        if (last) out.push('');
      } else out.push(seg);
    });
    return out;
  }

  function parseURL(input, base) {
    let s = String(input)
      .replace(/^[\0- ]+|[\0- ]+$/g, '')
      .replace(/[\t\n\r]/g, '');
    const m = /^([a-zA-Z][a-zA-Z0-9+\-.]*):/.exec(s);
    let r;
    if (m) {
      const protocol = m[1].toLowerCase() + ':';
      const rest = s.slice(m[0].length);
      const special = protocol in SPECIAL;
      if (special) {
        if (base && base.protocol === protocol && !/^[/\\]/.test(rest)) return resolve(rest, base);
        r = parseAuthorityAndPath(protocol, rest.replace(/^[/\\]*/, ''), true);
      } else if (rest.startsWith('//')) {
        r = parseAuthorityAndPath(protocol, rest.slice(2), false);
      } else {
        // Opaque path (mailto:, data:, ...) or a path-only URL.
        const split = splitQueryHash(rest, false);
        const path = rest.startsWith('/')
          ? '/' + normalizePath(split.path.slice(1).split('/')).map(encPath).join('/')
          : encodeC0(split.path);
        r = {
          protocol,
          username: '',
          password: '',
          hostname: '',
          port: '',
          auth: false,
          pathname: path,
          search: split.search,
          hash: split.hash,
          opaque: !rest.startsWith('/'),
        };
      }
    } else {
      if (!base) throw null;
      r = resolve(s, base);
    }
    return r;
  }

  function splitQueryHash(rest, special) {
    let hash = '',
      search = '';
    const h = rest.indexOf('#');
    if (h >= 0) {
      hash = rest.slice(h + 1);
      rest = rest.slice(0, h);
    }
    const q = rest.indexOf('?');
    if (q >= 0) {
      search = rest.slice(q + 1);
      rest = rest.slice(0, q);
    }
    return {
      path: rest,
      search: q >= 0 ? '?' + keepEscapes(encodeSet(search, special ? SPECIAL_QUERY_SET : QUERY_SET)) : '',
      hash: h >= 0 ? '#' + keepEscapes(encodeSet(hash, FRAGMENT_SET)) : '',
    };
  }

  function parseAuthorityAndPath(protocol, rest, special) {
    const end = rest.search(special ? /[/\\?#]/ : /[/?#]/);
    const authority = end < 0 ? rest : rest.slice(0, end);
    const after = end < 0 ? '' : rest.slice(end);
    let username = '',
      password = '',
      hostport = authority;
    const at = authority.lastIndexOf('@');
    if (at >= 0) {
      const info = authority.slice(0, at);
      hostport = authority.slice(at + 1);
      const colon = info.indexOf(':');
      username = keepEscapes(encodeSet(colon < 0 ? info : info.slice(0, colon), USERINFO_SET));
      password = colon < 0 ? '' : keepEscapes(encodeSet(info.slice(colon + 1), USERINFO_SET));
    }
    let hostname = hostport,
      port = '';
    const pm = /:(\d*)$/.exec(hostport);
    if (pm && !/^\[[^\]]*$/.test(hostport.slice(0, pm.index))) {
      hostname = hostport.slice(0, pm.index);
      if (pm[1] !== '') {
        const n = parseInt(pm[1], 10);
        if (n > 65535) throw null;
        port = String(n) === SPECIAL[protocol] ? '' : String(n);
      }
    } else if (/:[^\]]*$/.test(hostport) && hostport[0] !== '[') throw null;
    if (hostname === '' && special && protocol !== 'file:') throw null;
    hostname = hostname === '' ? '' : parseHost(hostname, special);
    const split = splitQueryHash(
      special ? after.replace(/\\/g, (c, i) => (after.slice(0, i).match(/[?#]/) ? c : '/')) : after,
      special,
    );
    let segments = split.path === '' ? (special ? [''] : []) : split.path.slice(1).split('/');
    segments = normalizePath(segments);
    const pathname = split.path === '' && !special ? '' : '/' + segments.map(encPath).join('/');
    return {
      protocol,
      username,
      password,
      hostname,
      port,
      auth: true,
      pathname,
      search: split.search,
      hash: split.hash,
      opaque: false,
    };
  }

  function resolve(rel, base) {
    const special = base.protocol in SPECIAL;
    const r = { ...base, hash: '' };
    if (base.opaque) {
      if (rel[0] !== '#') throw null;
      r.hash = splitQueryHash(rel, special).hash;
      return r;
    }
    if (rel === '') return r;
    if (/^[/\\]{2}/.test(rel) && (special || rel.startsWith('//')))
      return parseAuthorityAndPath(base.protocol, rel.slice(2), special);
    if (rel[0] === '#') {
      r.hash = splitQueryHash(rel, special).hash;
      return r;
    }
    if (rel[0] === '?') {
      const split = splitQueryHash(rel, special);
      r.search = split.search;
      r.hash = split.hash;
      return r;
    }
    const split = splitQueryHash(special ? rel.replace(/\\/g, '/') : rel, special);
    let segments;
    if (split.path[0] === '/') segments = split.path.slice(1).split('/');
    else {
      const dir = base.pathname.split('/').slice(1, -1);
      segments = dir.concat(split.path.split('/'));
    }
    r.pathname = '/' + normalizePath(segments).map(encPath).join('/');
    r.search = split.search;
    r.hash = split.hash;
    return r;
  }

  const invalid = (input) =>
    new TypeError(`Failed to construct 'URL': Invalid URL${input === undefined ? '' : ` '${input}'`}`);

  class URL {
    constructor(url, base) {
      let b;
      if (base !== undefined) {
        try {
          b = parseURL(base instanceof URL ? base.href : base);
        } catch (e) {
          throw e instanceof TypeError ? e : invalid(base);
        }
      }
      try {
        this[S] = parseURL(url instanceof URL ? url.href : url, b);
      } catch (e) {
        throw e instanceof TypeError ? e : invalid(url);
      }
      const params = new URLSearchParams(this[S].search);
      params[S].update = () => {
        const q = params.toString();
        this[S].search = q ? '?' + q : '';
      };
      this[S].params = params;
    }
    static canParse(url, base) {
      try {
        new URL(url, base);
        return true;
      } catch {
        return false;
      }
    }
    static parse(url, base) {
      try {
        return new URL(url, base);
      } catch {
        return null;
      }
    }
    get href() {
      const r = this[S];
      let auth = '';
      if (r.auth) {
        auth = '//';
        if (r.username || r.password) auth += r.username + (r.password ? ':' + r.password : '') + '@';
        auth += r.hostname + (r.port ? ':' + r.port : '');
      } else if (!r.opaque && r.pathname.startsWith('//')) auth = '/.';
      return r.protocol + auth + r.pathname + r.search + r.hash;
    }
    set href(v) {
      const r = parseURL(v);
      Object.assign(this[S], r);
      this[S].params[S].list = parseForm(r.search.slice(1));
    }
    get origin() {
      const r = this[S];
      if (r.protocol in SPECIAL && r.protocol !== 'file:')
        return r.protocol + '//' + r.hostname + (r.port ? ':' + r.port : '');
      return 'null';
    }
    get protocol() {
      return this[S].protocol;
    }
    set protocol(v) {
      const p = String(v).replace(/:.*$/, '').toLowerCase() + ':';
      if (!/^[a-z][a-z0-9+\-.]*:$/.test(p) || p in SPECIAL !== this[S].protocol in SPECIAL) return;
      this[S].protocol = p;
      if (this[S].port === SPECIAL[p]) this[S].port = '';
    }
    get username() {
      return this[S].username;
    }
    set username(v) {
      if (this[S].hostname) this[S].username = keepEscapes(encodeSet(String(v), USERINFO_SET));
    }
    get password() {
      return this[S].password;
    }
    set password(v) {
      if (this[S].hostname) this[S].password = keepEscapes(encodeSet(String(v), USERINFO_SET));
    }
    get host() {
      const r = this[S];
      return r.hostname + (r.port ? ':' + r.port : '');
    }
    set host(v) {
      if (this[S].opaque) return;
      try {
        const r = parseAuthorityAndPath(
          this[S].protocol,
          String(v).replace(/[/\\?#].*$/, ''),
          this[S].protocol in SPECIAL,
        );
        this[S].hostname = r.hostname;
        if (/:\d+$/.test(String(v))) this[S].port = r.port;
      } catch {}
    }
    get hostname() {
      return this[S].hostname;
    }
    set hostname(v) {
      if (this[S].opaque) return;
      try {
        this[S].hostname = parseHost(String(v).replace(/[:/\\?#].*$/, ''), this[S].protocol in SPECIAL);
      } catch {}
    }
    get port() {
      return this[S].port;
    }
    set port(v) {
      const m = /^\d*/.exec(String(v))[0];
      if (!this[S].hostname || this[S].protocol === 'file:') return;
      if (m === '') {
        if (String(v) === '') this[S].port = '';
        return;
      }
      const n = parseInt(m, 10);
      if (n > 65535) return;
      this[S].port = String(n) === SPECIAL[this[S].protocol] ? '' : String(n);
    }
    get pathname() {
      return this[S].pathname;
    }
    set pathname(v) {
      if (this[S].opaque) return;
      const special = this[S].protocol in SPECIAL;
      let p = String(v);
      if (special) p = p.replace(/\\/g, '/');
      const segs = (p[0] === '/' ? p.slice(1) : p).split('/');
      this[S].pathname = '/' + normalizePath(segs).map(encPath).join('/');
    }
    get search() {
      return this[S].search.length > 1 ? this[S].search : '';
    }
    set search(v) {
      let s = String(v);
      if (s[0] === '?') s = s.slice(1);
      this[S].search =
        s === '' ? '' : '?' + keepEscapes(encodeSet(s, this[S].protocol in SPECIAL ? SPECIAL_QUERY_SET : QUERY_SET));
      this[S].params[S].list = parseForm(s);
    }
    get searchParams() {
      return this[S].params;
    }
    get hash() {
      return this[S].hash.length > 1 ? this[S].hash : '';
    }
    set hash(v) {
      let s = String(v);
      if (s[0] === '#') s = s.slice(1);
      this[S].hash = s === '' ? '' : '#' + keepEscapes(encodeSet(s, FRAGMENT_SET));
    }
    toString() {
      return this.href;
    }
    toJSON() {
      return this.href;
    }
  }
  Object.defineProperty(URL.prototype, Symbol.toStringTag, { value: 'URL' });

  // ---------------------------------------------------------------- Blob

  class Blob {
    constructor(parts = [], options = {}) {
      const chunks = [];
      for (const p of Array.from(parts)) {
        if (p instanceof Blob) chunks.push(p[S].bytes);
        else if (p instanceof ArrayBuffer || ArrayBuffer.isView(p)) chunks.push(bytesOf(p));
        else chunks.push(encoder.encode(String(p)));
      }
      const size = chunks.reduce((n, c) => n + c.length, 0);
      const bytes = new Uint8Array(size);
      let at = 0;
      for (const c of chunks) {
        bytes.set(c, at);
        at += c.length;
      }
      const type = options && options.type !== undefined ? String(options.type) : '';
      this[S] = { bytes, type: /[^\x20-\x7e]/.test(type) ? '' : type.toLowerCase() };
    }
    get size() {
      return this[S].bytes.length;
    }
    get type() {
      return this[S].type;
    }
    slice(start = 0, end = this.size, type = '') {
      const n = this.size;
      const clamp = (v) => (v < 0 ? Math.max(n + v, 0) : Math.min(v, n));
      const b = new Blob([], { type });
      b[S].bytes = this[S].bytes.slice(clamp(start), Math.max(clamp(start), clamp(end)));
      return b;
    }
    text() {
      return Promise.resolve(decoder.decode(this[S].bytes));
    }
    arrayBuffer() {
      return Promise.resolve(this[S].bytes.slice().buffer);
    }
    bytes() {
      return Promise.resolve(this[S].bytes.slice());
    }
    stream() {
      throw UNSUPPORTED('Blob.stream() (ReadableStream)');
    }
  }
  Object.defineProperty(Blob.prototype, Symbol.toStringTag, { value: 'Blob' });

  define('URLSearchParams', URLSearchParams);
  define('URL', URL);
  define('Blob', Blob);
  installWebFiles(g, define);
  installFileReader(g, define, bytesToLatin1);
  define('AbortSignal', AbortSignal);
  define('AbortController', AbortController);

  // ---------------------------------------------------------------- Headers

  const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
  const FORBIDDEN = new Set([
    'accept-charset',
    'accept-encoding',
    'access-control-request-headers',
    'access-control-request-method',
    'connection',
    'content-length',
    'cookie',
    'cookie2',
    'date',
    'dnt',
    'expect',
    'host',
    'keep-alive',
    'origin',
    'referer',
    'set-cookie',
    'te',
    'trailer',
    'transfer-encoding',
    'upgrade',
    'via',
  ]);
  const forbiddenRequest = (n) => FORBIDDEN.has(n) || n.startsWith('proxy-') || n.startsWith('sec-');
  const headerName = (n) => {
    n = String(n);
    if (!TOKEN.test(n)) throw new TypeError(`Headers: Invalid name '${n}'`);
    return n.toLowerCase();
  };
  const headerValue = (v) => {
    v = String(v).replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, '');
    if (/[\0\n\r]/.test(v)) throw new TypeError(`Headers: Invalid value '${v}'`);
    return v;
  };

  class Headers {
    constructor(init) {
      this[S] = { map: new Map(), guard: 'none' };
      fillHeaders(this, init);
    }
    append(name, value) {
      name = headerName(name);
      value = headerValue(value);
      if (!allowed(this, name)) return;
      const m = this[S].map;
      if (m.has(name)) m.get(name).push(value);
      else m.set(name, [value]);
    }
    delete(name) {
      name = headerName(name);
      if (!allowed(this, name)) return;
      this[S].map.delete(name);
    }
    get(name) {
      const v = this[S].map.get(headerName(name));
      return v ? v.join(', ') : null;
    }
    getSetCookie() {
      return (this[S].map.get('set-cookie') || []).slice();
    }
    has(name) {
      return this[S].map.has(headerName(name));
    }
    set(name, value) {
      name = headerName(name);
      value = headerValue(value);
      if (!allowed(this, name)) return;
      this[S].map.set(name, [value]);
    }
    forEach(fn, thisArg) {
      for (const [k, v] of this) fn.call(thisArg, v, k, this);
    }
    *entries() {
      const names = [...this[S].map.keys()].sort();
      for (const n of names) {
        const v = this[S].map.get(n);
        if (!v) continue;
        if (n === 'set-cookie') for (const c of v) yield [n, c];
        else yield [n, v.join(', ')];
      }
    }
    *keys() {
      for (const [k] of this) yield k;
    }
    *values() {
      for (const [, v] of this) yield v;
    }
    [Symbol.iterator]() {
      return this.entries();
    }
  }
  Object.defineProperty(Headers.prototype, Symbol.toStringTag, { value: 'Headers' });

  function allowed(h, name) {
    const guard = h[S].guard;
    if (guard === 'immutable') throw new TypeError('Headers are immutable');
    if (guard === 'request' && forbiddenRequest(name)) return false;
    if (guard === 'response' && (name === 'set-cookie' || name === 'set-cookie2')) return false;
    return true;
  }

  function fillHeaders(h, init) {
    if (init == null) return;
    if (init instanceof Headers) {
      for (const [k, v] of init[S].map) for (const x of v) h.append(k, x);
    } else if (typeof init === 'object' && typeof init[Symbol.iterator] === 'function') {
      for (const pair of init) {
        const p = Array.from(pair);
        if (p.length !== 2) throw new TypeError("Failed to construct 'Headers': Invalid value");
        h.append(p[0], p[1]);
      }
    } else if (typeof init === 'object') {
      for (const k of Object.keys(init)) h.append(k, init[k]);
    } else
      throw new TypeError(
        "Failed to construct 'Headers': The provided value is not of type '(record<ByteString, ByteString> or sequence<sequence<ByteString>>)'.",
      );
  }

  function guarded(guard, init) {
    const h = new Headers();
    h[S].guard = guard === 'immutable' ? 'none' : guard;
    fillHeaders(h, init);
    h[S].guard = guard;
    return h;
  }

  // ---------------------------------------------------------------- bodies

  // A body: {bytes?: Uint8Array, text?: string, wait?: Promise} \u2014 `wait` resolves (to a body)
  // when a fetched body arrives after the head.
  const bodyBytes = (b) => (b.bytes ? b.bytes : (b.bytes = encoder.encode(b.text)));
  const bodyText = (b) => (b.text !== undefined ? b.text : decoder.decode(b.bytes));

  function consume(self, read) {
    const s = self[S];
    if (s.used) return Promise.reject(new TypeError('Body is unusable: Body has already been read'));
    if (s.body === null) return Promise.resolve(read({ bytes: new Uint8Array(0), text: '' }));
    s.used = true;
    const ready = s.body.wait ? s.body.wait : Promise.resolve(s.body);
    return ready.then(read);
  }

  const BodyMixin = {
    get bodyUsed() {
      return this[S].used;
    },
    get body() {
      if (this[S].body === null) return null;
      throw UNSUPPORTED(`${this instanceof Request ? 'Request' : 'Response'}.body (ReadableStream)`);
    },
    text() {
      return consume(this, bodyText);
    },
    json() {
      return consume(this, (b) => JSON.parse(bodyText(b)));
    },
    arrayBuffer() {
      return consume(this, (b) => bodyBytes(b).slice().buffer);
    },
    bytes() {
      return consume(this, (b) => bodyBytes(b).slice());
    },
    blob() {
      const type = this.headers.get('content-type') || '';
      return consume(this, (b) => new Blob([bodyBytes(b)], { type }));
    },
    formData() {
      return Promise.reject(UNSUPPORTED('formData()'));
    },
  };
  function mixBody(C) {
    for (const k of Object.getOwnPropertyNames(BodyMixin))
      Object.defineProperty(C.prototype, k, Object.getOwnPropertyDescriptor(BodyMixin, k));
  }
  function cloneBody(b) {
    if (b === null) return null;
    if (b.wait) {
      const wait = b.wait.then((x) => ({ text: x.text, bytes: x.bytes && x.bytes.slice() }));
      wait.catch(() => {});
      return { wait };
    }
    return { text: b.text, bytes: b.bytes && b.bytes.slice() };
  }

  // ---------------------------------------------------------------- Request

  const METHODS = { DELETE: 1, GET: 1, HEAD: 1, OPTIONS: 1, POST: 1, PUT: 1, PATCH: 0 };
  const parseRequestURL = (input) => {
    try {
      const u = new URL(input);
      if (u.username || u.password)
        throw new TypeError(
          `Failed to construct 'Request': Request cannot be constructed from a URL that includes credentials: ${input}`,
        );
      return u.href;
    } catch (e) {
      if (e instanceof TypeError && /credentials|not supported on native targets/.test(e.message)) throw e;
      throw new TypeError(`Failed to construct 'Request': Failed to parse URL from ${input}`);
    }
  };

  class Request {
    constructor(input, init = {}) {
      init = init || {};
      let base = null;
      if (input instanceof Request) base = input[S];
      const url = base ? base.url : parseRequestURL(String(input));
      let method = init.method !== undefined ? String(init.method) : base ? base.method : 'GET';
      if (!TOKEN.test(method))
        throw new TypeError(`Failed to construct 'Request': '${method}' is not a valid HTTP method.`);
      const upper = method.toUpperCase();
      if (upper === 'CONNECT' || upper === 'TRACE' || upper === 'TRACK')
        throw new TypeError(`Failed to construct 'Request': '${method}' HTTP method is unsupported.`);
      if (upper in METHODS && METHODS[upper]) method = upper;
      const redirect = init.redirect !== undefined ? String(init.redirect) : base ? base.redirect : 'follow';
      if (!['follow', 'error', 'manual'].includes(redirect))
        throw new TypeError(
          `Failed to construct 'Request': The provided value '${redirect}' is not a valid enum value of type RequestRedirect.`,
        );
      const signal = init.signal !== undefined ? init.signal : base ? base.signal : null;
      if (signal != null && !(signal instanceof g.AbortSignal))
        throw new TypeError("Failed to construct 'Request': member signal is not of type AbortSignal.");
      const headers = guarded('request', init.headers !== undefined ? init.headers : base ? base.headers : undefined);
      let body = null;
      if (init.body != null) {
        if (method === 'GET' || method === 'HEAD')
          throw new TypeError("Failed to construct 'Request': Request with GET/HEAD method cannot have body.");
        const ex = extractBody(g, init.body);
        body = ex.body;
        if (ex.type && !headers.has('content-type')) headers.append('content-type', ex.type);
      } else if (base && base.body !== null) {
        if (base.used)
          throw new TypeError(
            "Failed to construct 'Request': Cannot construct a Request with a Request object that has already been used.",
          );
        if (method === 'GET' || method === 'HEAD')
          throw new TypeError("Failed to construct 'Request': Request with GET/HEAD method cannot have body.");
        body = base.body;
        base.used = true;
      }
      this[S] = {
        url,
        method,
        headers,
        body,
        used: false,
        redirect,
        signal: g.AbortSignal.any(signal ? [signal] : []),
        credentials:
          init.credentials !== undefined ? String(init.credentials) : base ? base.credentials : 'same-origin',
        mode: init.mode !== undefined ? String(init.mode) : base ? base.mode : 'cors',
        cache: init.cache !== undefined ? String(init.cache) : base ? base.cache : 'default',
        referrer: base ? base.referrer : 'about:client',
        referrerPolicy:
          init.referrerPolicy !== undefined ? String(init.referrerPolicy) : base ? base.referrerPolicy : '',
        integrity: init.integrity !== undefined ? String(init.integrity) : base ? base.integrity : '',
        keepalive: init.keepalive !== undefined ? !!init.keepalive : base ? base.keepalive : false,
      };
    }
    get url() {
      return this[S].url;
    }
    get method() {
      return this[S].method;
    }
    get headers() {
      return this[S].headers;
    }
    get signal() {
      return this[S].signal;
    }
    get redirect() {
      return this[S].redirect;
    }
    get credentials() {
      return this[S].credentials;
    }
    get mode() {
      return this[S].mode;
    }
    get cache() {
      return this[S].cache;
    }
    get referrer() {
      return this[S].referrer;
    }
    get referrerPolicy() {
      return this[S].referrerPolicy;
    }
    get integrity() {
      return this[S].integrity;
    }
    get keepalive() {
      return this[S].keepalive;
    }
    get destination() {
      return '';
    }
    clone() {
      if (this[S].used) throw new TypeError("Failed to execute 'clone' on 'Request': Request body is already used");
      const r = Object.create(Request.prototype);
      r[S] = {
        ...this[S],
        headers: guarded('request', this.headers),
        signal: g.AbortSignal.any([this.signal]),
        body: cloneBody(this[S].body),
      };
      return r;
    }
  }
  mixBody(Request);
  Object.defineProperty(Request.prototype, Symbol.toStringTag, { value: 'Request' });

  // ---------------------------------------------------------------- Response

  const NULL_BODY = new Set([101, 103, 204, 205, 304]);
  const REDIRECT = new Set([301, 302, 303, 307, 308]);

  class Response {
    constructor(body = null, init = {}) {
      init = init || {};
      const status = init.status !== undefined ? Number(init.status) : 200;
      if (!(status >= 200 && status <= 599) || Math.floor(status) !== status)
        throw new RangeError(
          `Failed to construct 'Response': The status provided (${init.status}) is outside the range [200, 599].`,
        );
      const statusText = init.statusText !== undefined ? String(init.statusText) : '';
      if (/[^\t\x20-\x7e\x80-\xff]/.test(statusText))
        throw new TypeError("Failed to construct 'Response': Invalid statusText");
      const headers = guarded('response', init.headers);
      let b = null;
      if (body != null) {
        if (NULL_BODY.has(status))
          throw new TypeError("Failed to construct 'Response': Response with null body status cannot have body");
        const ex = extractBody(g, body);
        b = ex.body;
        if (ex.type && !headers.has('content-type')) headers.append('content-type', ex.type);
      }
      this[S] = { status, statusText, headers, body: b, used: false, type: 'default', url: '', redirected: false };
    }
    static error() {
      const r = new Response(null, { status: 200 });
      Object.assign(r[S], { status: 0, type: 'error', headers: guarded('immutable') });
      return r;
    }
    static json(data, init = {}) {
      const text = JSON.stringify(data);
      if (text === undefined)
        throw new TypeError("Failed to execute 'json' on 'Response': The data provided cannot be converted to JSON.");
      const headers = new Headers(init && init.headers);
      if (!headers.has('content-type')) headers.set('content-type', 'application/json');
      return new Response(text, { ...init, headers });
    }
    static redirect(url, status = 302) {
      const href = new URL(url).href;
      if (!REDIRECT.has(status))
        throw new RangeError("Failed to execute 'redirect' on 'Response': Invalid status code");
      const r = new Response(null, { status, headers: { location: href } });
      r[S].headers[S].guard = 'immutable';
      return r;
    }
    get type() {
      return this[S].type;
    }
    get url() {
      return this[S].url;
    }
    get redirected() {
      return this[S].redirected;
    }
    get status() {
      return this[S].status;
    }
    get ok() {
      return this[S].status >= 200 && this[S].status <= 299;
    }
    get statusText() {
      return this[S].statusText;
    }
    get headers() {
      return this[S].headers;
    }
    clone() {
      if (this[S].used) throw new TypeError("Failed to execute 'clone' on 'Response': Response body is already used");
      const r = new Response(null);
      const headers = guarded(this[S].headers[S].guard, this[S].headers);
      r[S] = { ...this[S], headers, body: cloneBody(this[S].body), used: false };
      return r;
    }
  }
  mixBody(Response);
  Object.defineProperty(Response.prototype, Symbol.toStringTag, { value: 'Response' });

  define('Headers', Headers);
  define('Request', Request);
  define('Response', Response);

  // ---------------------------------------------------------------- fetch

  let nextId = 1;
  const inflight = new Map();

  function wireBody(b) {
    if (b === null) return null;
    if (b.text !== undefined) return { text: b.text };
    return { latin1: bytesToLatin1(b.bytes) };
  }
  function fromWire(b) {
    if (!b) return { text: '' };
    if (typeof b.text === 'string') return { text: b.text };
    return { bytes: latin1ToBytes(b.latin1 || '') };
  }

  function fetch(input, init) {
    return new Promise((resolve, reject) => {
      let request;
      try {
        request = new Request(input, init);
      } catch (e) {
        reject(e);
        return;
      }
      const r = request[S];
      const signal = r.signal;
      if (signal.aborted) {
        reject(signal.reason);
        return;
      }
      if (!/^https?:$/.test(new URL(r.url).protocol)) {
        reject(
          new TypeError(
            `Failed to fetch: the URL scheme of ${r.url} is not supported on native targets (http and https only)`,
          ),
        );
        return;
      }
      if (r.redirect === 'manual') {
        reject(UNSUPPORTED("fetch with redirect: 'manual'"));
        return;
      }
      if (!post) {
        reject(
          new TypeError(
            'Failed to fetch: there is no network while the build-time snapshot is baked (fetch from an effect or an event, not during render)',
          ),
        );
        return;
      }
      if (r.body && r.body.wait) {
        reject(UNSUPPORTED('A streamed request body'));
        return;
      }
      if (r.body) r.used = true;
      const id = nextId++;
      const state = { request, resolve, reject, response: null, settleBody: null };
      const onAbort = () => {
        if (inflight.get(id) !== state) return;
        inflight.delete(id);
        post('net', JSON.stringify({ op: 'abort', id }));
        if (state.response) state.settleBody(false, signal.reason);
        else reject(signal.reason);
      };
      state.done = () => {
        inflight.delete(id);
        signal.removeEventListener('abort', onAbort);
      };
      signal.addEventListener('abort', onAbort, { once: true });
      inflight.set(id, state);
      // fetch adds `Accept: */*` when the request has none (not visible in request.headers).
      const headers = [...r.headers];
      if (!r.headers.has('accept')) headers.push(['accept', '*/*']);
      post('net', JSON.stringify({ op: 'fetch', id, method: r.method, url: r.url, headers, body: wireBody(r.body) }));
    });
  }

  g.__bakeNet = (id, event) => {
    const state = inflight.get(id);
    if (!state) return true;
    if (event.type === 'head') {
      const r = state.request[S];
      if (r.redirect === 'error' && event.redirected) {
        state.done();
        post('net', JSON.stringify({ op: 'abort', id }));
        state.reject(new TypeError('Failed to fetch: the response was redirected and the request has redirect: error'));
        return true;
      }
      const response = new Response(null);
      let body = null;
      if (r.method !== 'HEAD' && !NULL_BODY.has(event.status)) {
        if (event.body) body = fromWire(event.body);
        else {
          let settle;
          const wait = new Promise((res, rej) => {
            settle = (ok, v) => (ok ? res(v) : rej(v));
          });
          wait.catch(() => {});
          body = { wait };
          state.settleBody = settle;
        }
      }
      response[S] = {
        status: event.status,
        statusText: event.statusText || '',
        body,
        used: false,
        type: 'basic',
        url: event.url || r.url,
        redirected: !!event.redirected,
        headers: guarded('immutable', event.headers || []),
      };
      state.response = response;
      if (!state.settleBody) state.done();
      else
        state.settleBody = ((settle) => (ok, v) => {
          state.done();
          settle(ok, v);
        })(state.settleBody);
      state.resolve(response);
    } else if (event.type === 'body') {
      if (state.settleBody) state.settleBody(true, fromWire(event.body));
      else state.done();
    } else {
      const error = new TypeError(event.message || 'Failed to fetch');
      if (state.settleBody) state.settleBody(false, error);
      else {
        state.done();
        state.reject(error);
      }
    }
    return true;
  };

  define('fetch', fetch);
}
