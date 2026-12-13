// DOMException for the native targets (Hermes has none): web-fetch.js (AbortError, TimeoutError,
// NetworkError) and web-crypto.js (TypeMismatchError, QuotaExceededError) install the same class,
// whichever runs first. Plain module, no imports.

const DOM_CODES = {
  IndexSizeError: 1,
  HierarchyRequestError: 3,
  WrongDocumentError: 4,
  InvalidCharacterError: 5,
  NoModificationAllowedError: 7,
  NotFoundError: 8,
  NotSupportedError: 9,
  InvalidStateError: 11,
  SyntaxError: 12,
  InvalidModificationError: 13,
  NamespaceError: 14,
  InvalidAccessError: 15,
  TypeMismatchError: 17,
  SecurityError: 18,
  NetworkError: 19,
  AbortError: 20,
  URLMismatchError: 21,
  QuotaExceededError: 22,
  TimeoutError: 23,
  InvalidNodeTypeError: 24,
  DataCloneError: 25,
};

export class DOMExceptionPolyfill extends Error {
  constructor(message = '', name = 'Error') {
    super(String(message));
    Object.defineProperty(this, 'name', { value: String(name), configurable: true, writable: true });
  }
  get code() {
    return DOM_CODES[this.name] || 0;
  }
}
DOMExceptionPolyfill.ABORT_ERR = 20;
DOMExceptionPolyfill.TIMEOUT_ERR = 23;
DOMExceptionPolyfill.NETWORK_ERR = 19;
DOMExceptionPolyfill.TYPE_MISMATCH_ERR = 17;
DOMExceptionPolyfill.QUOTA_EXCEEDED_ERR = 22;

/** `g.DOMException` (installed when the engine has none). */
export function installDOMException(g) {
  if (typeof g.DOMException === 'undefined') {
    Object.defineProperty(g, 'DOMException', {
      value: DOMExceptionPolyfill,
      writable: true,
      configurable: true,
      enumerable: false,
    });
  }
  return g.DOMException;
}
