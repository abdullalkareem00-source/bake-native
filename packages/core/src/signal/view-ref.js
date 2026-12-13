import { transform } from '../transform.js';
import { transformFunctions, unitOpacity } from '../view-ref.js';

export function createSignalViewRefs(signalSession) {
  const { bn } = signalSession;
  const bnTranslate = typeof bn?.translate === 'function' ? bn.translate : null;
  const bindTranslation = bn?.bindTranslation;
  class SignalViewRef {
    constructor(el, id) {
      this.$$bakeView = el;
      this._id = id;
      this._rec = null;
      this._handle = null;
      this._translate = null;
    }
    setTransform(t, y) {
      let x = t;
      if (typeof t !== 'number') {
        if (t?._pure === 1) {
          x = t._tx;
          y = t._ty;
        } else {
          const f = transformFunctions(t);
          if (f.length !== 3 || f[0] !== 1) return signalSession.setTransformDirect(this._id, t);
          x = f[1];
          y = f[2];
        }
      }
      if (!Number.isFinite(x) || !Number.isFinite(y))
        throw new RangeError('View ref: setTransform takes finite numbers');
      if (bnTranslate) {
        let rec = this._rec;
        if (!rec || rec.destroyed) this._rec = rec = signalSession.nodes.get(this._id) ?? null;
        if (!rec?.handle) {
          this._handle = this._translate = null;
          return false;
        }
        if (bindTranslation && this._handle !== rec.handle) {
          this._handle = rec.handle;
          this._translate = bindTranslation(rec.handle);
        }
        // Call without a receiver so Hermes needn't wrap the ref in a JSI handle on every frame.
        const translate = this._translate;
        const applied = translate ? translate(x, y) : bnTranslate(rec.handle, x, y);
        if (applied !== true) signalSession.scheduleDirectCommit();
        return true;
      }
      return signalSession.setTransformDirect(this._id, typeof t === 'number' ? transform().translate(x, y) : t);
    }
    setOpacity(o) {
      unitOpacity(o);
      return signalSession.setOpacityDirect(this._id, o);
    }
  }
  const signalViewRefs = new WeakMap();
  return {
    ref(el) {
      if (el == null) return null;
      let handle = signalViewRefs.get(el);
      if (handle === undefined) {
        handle = new SignalViewRef(el, el.id ?? el);
        signalViewRefs.set(el, handle);
      }
      return handle;
    },
  };
}
