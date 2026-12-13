// Counting must not allocate a second copy of a potentially multi-megabyte message.
function utf8Length(text) {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const point = text.codePointAt(i);
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
    if (point >= 0x10000) i++;
  }
  return bytes;
}

// Host callbacks arrive on the runtime thread. One listener multiplexes the sockets of this root.
export function installWebSocket(g, blobBytes) {
  const sockets = new Map();
  let nextId = 1;
  const invoke = (method, ...args) => {
    try {
      return g.__bn.invokeModule('WebSocket', method, args);
    } catch {
      // JSI throws on a host error. Surface failures through the socket's async events.
      return false;
    }
  };
  const syntax = (message) => new g.DOMException(message, 'SyntaxError');

  class WebSocket {
    constructor(url, protocols = []) {
      if (!arguments.length) throw new TypeError('WebSocket requires a URL');
      let parsed;
      try {
        parsed = new g.URL(url);
      } catch {
        throw syntax('WebSocket requires an absolute URL');
      }
      if (parsed.protocol === 'https:') parsed.protocol = 'wss:';
      if (parsed.protocol === 'http:') parsed.protocol = 'ws:';
      if (!['ws:', 'wss:'].includes(parsed.protocol) || parsed.href.includes('#'))
        throw syntax('Invalid WebSocket URL');
      const offered = typeof protocols === 'string' ? [protocols] : Array.from(protocols, String);
      if (
        new Set(offered).size !== offered.length ||
        offered.some((p) => !/^[!#$%&'*+.^_\x60|~0-9A-Za-z-]+$/.test(p))
      ) {
        throw syntax('Invalid or duplicate WebSocket subprotocol');
      }
      this._id = nextId++;
      this._url = parsed.href;
      this._origin = parsed.origin;
      this._state = 0;
      this._protocol = '';
      this._binaryType = 'blob';
      this._buffered = 0;
      this._pending = 0;
      this._listeners = new Map();
      this._handlers = Object.create(null);
      sockets.set(this._id, this);
      if (!invoke('open', this._id, this.url, offered)) this._fail();
    }
    get url() {
      return this._url;
    }
    get readyState() {
      return this._state;
    }
    get protocol() {
      return this._protocol;
    }
    get extensions() {
      return '';
    }
    get binaryType() {
      return this._binaryType;
    }
    set binaryType(value) {
      if (value === 'arraybuffer' || value === 'blob') this._binaryType = value;
    }
    get bufferedAmount() {
      return this._buffered;
    }

    send(data) {
      if (!arguments.length) throw new TypeError('WebSocket.send requires data');
      if (this._state === 0) throw new g.DOMException('WebSocket is connecting', 'InvalidStateError');
      if (data instanceof g.Blob) data = blobBytes(data);
      else if (!(data instanceof ArrayBuffer || ArrayBuffer.isView(data))) data = String(data);
      const size = typeof data === 'string' ? utf8Length(data) : data.byteLength;
      this._buffered += size;
      if (this._state !== 1) return;
      if (this._buffered > 16 * 1024 * 1024 || this._pending >= 16_384 || !invoke('send', this._id, data))
        this._cancel();
      else this._pending++;
    }
    _cancel() {
      this._state = 2;
      invoke('cancel', this._id);
      this._fail();
    }
    _fail() {
      if (!sockets.delete(this._id)) return;
      g.setTimeout(() => this._end('error'), 0);
    }
    _end(type, code = 1006, reason = '') {
      if (this._deadline != null) g.clearTimeout(this._deadline);
      this._state = 3;
      if (type === 'error') this._emit('error');
      this._emit('close', { code, reason, wasClean: type === 'close' });
    }
    _finishClose() {
      if (!invoke('close', this._id, ...this._closeArgs)) this._cancel();
    }
    close(code, reason = '') {
      if (code !== undefined && code !== 1000 && !(Number.isInteger(code) && code >= 3000 && code <= 4999)) {
        throw new g.DOMException('Invalid WebSocket close code', 'InvalidAccessError');
      }
      reason = String(reason);
      if (utf8Length(reason) > 123) throw syntax('Close reason exceeds 123 UTF-8 bytes');
      if (this._state >= 2 || !sockets.has(this._id)) return;
      if (this._state === 0) return this._cancel();
      this._state = 2;
      // URLSession cancels outstanding sends when asked to close. Drain them first.
      // Include the drain in the deadline, even if the peer stops reading.
      this._deadline = g.setTimeout(() => this._cancel(), 30_000);
      this._closeArgs = [code ?? 1000, reason];
      if (!this._pending) this._finishClose();
    }
    addEventListener(type, listener, options) {
      if (!listener) return;
      let listeners = this._listeners.get(type);
      if (!listeners) this._listeners.set(type, (listeners = new Map()));
      if (!listeners.has(listener)) listeners.set(listener, { once: !!options?.once });
    }
    removeEventListener(type, listener) {
      this._listeners.get(type)?.delete(listener);
    }
    _emit(type, fields) {
      const event = { type, target: this, currentTarget: this, ...fields };
      const call = (fn) => {
        try {
          if (typeof fn === 'function') fn.call(this, event);
          else fn?.handleEvent(event);
        } catch (err) {
          g.console.error(err);
        }
      };
      const listeners = this._listeners.get(type);
      if (!listeners) return;
      for (const [fn, entry] of Array.from(listeners)) {
        if (listeners.get(fn) !== entry) continue;
        if (entry.once) listeners.delete(fn);
        call(fn);
      }
    }
  }

  function receive({ id, type, data, code, reason }) {
    const socket = sockets.get(id);
    if (!socket) return;
    if (type === 'open' && socket._state === 0) {
      socket._protocol = data || '';
      socket._state = 1;
      socket._emit('open');
    } else if (type === 'sent') {
      socket._buffered = Math.max(0, socket._buffered - data);
      if (--socket._pending === 0 && socket._closeArgs) socket._finishClose();
    } else if (type === 'message' && socket._state === 1) {
      if (typeof data !== 'string') data = socket.binaryType === 'blob' ? new g.Blob([data]) : data.buffer;
      socket._emit('message', { data, origin: socket._origin });
    } else if (type === 'close' || type === 'error') {
      sockets.delete(id);
      if (type === 'error') socket._end('error');
      else socket._end('close', code, reason);
    }
  }

  // Replacing an on* handler preserves its position among addEventListener registrations.
  for (const type of ['open', 'message', 'error', 'close']) {
    function handler(event) {
      this._handlers[type].call(this, event);
    }
    Object.defineProperty(WebSocket.prototype, 'on' + type, {
      configurable: true,
      enumerable: true,
      get() {
        return this._handlers[type] ?? null;
      },
      set(fn) {
        if (typeof fn === 'function') {
          this._handlers[type] = fn;
          this.addEventListener(type, handler);
        } else {
          delete this._handlers[type];
          this.removeEventListener(type, handler);
        }
      },
    });
  }
  for (const [name, value] of Object.entries({ CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 })) {
    Object.defineProperty(WebSocket, name, { value, enumerable: true });
    Object.defineProperty(WebSocket.prototype, name, { value, enumerable: true });
  }
  const listeners = (g.__bnHostListeners ??= Object.create(null));
  (listeners.WebSocket ??= []).push(receive);
  Object.defineProperty(g, 'WebSocket', { value: WebSocket, configurable: true, writable: true });
}
