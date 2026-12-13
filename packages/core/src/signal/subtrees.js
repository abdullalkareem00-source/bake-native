import { resetHandleProps } from './properties.js';
import { flushDirtySvgs, SVG_CHILD_TAGS } from './svg.js';
import { flushDirtySwiftUis } from './swift-ui.js';

// Serialized descendants have no native handles. Nested hosts belong to the outermost
// payload, so editing or moving any descendant invalidates that native root.
export function createSubtrees(bn, clearHandle) {
  const platform = bn.platform ?? (typeof __bnPlatform !== 'undefined' ? __bnPlatform : undefined);
  const useNativeSwiftUi =
    platform === 'ios' && typeof bn.createCustom === 'function' && typeof bn.customPayload === 'function';
  const dirtySvgs = new Set();
  const dirtySwiftUis = new Set();

  function isRoot(rec) {
    return rec.type === 'svg' || (useNativeSwiftUi && rec.type === 'swiftui-host');
  }

  function invalidate(rec) {
    const root = rec.subtreeRoot || (isRoot(rec) ? rec : null);
    if (root) (root.type === 'svg' ? dirtySvgs : dirtySwiftUis).add(root);
    return root;
  }

  function setOwner(rec, root) {
    if (rec.subtreeRoot === root) return;
    rec.subtreeRoot = root;
    if (rec.handle) {
      clearHandle(rec);
      resetHandleProps(rec);
    }
    // A nested host moved out of a payload becomes the owner of its own children.
    const owner = root || (isRoot(rec) ? rec : null);
    for (let i = 0; i < rec.children.length; i++) setOwner(rec.children[i], owner);
  }

  return {
    useNativeSwiftUi,
    isRoot,
    invalidate,
    isChildType(type) {
      return SVG_CHILD_TAGS.has(type) || (useNativeSwiftUi && type.startsWith('swiftui-') && type !== 'swiftui-host');
    },
    attach(parent, child) {
      const root = invalidate(parent);
      if (root || child.subtreeRoot) setOwner(child, root);
      return root;
    },
    detach(parent, child) {
      if (child.subtreeRoot) setOwner(child, null);
      return invalidate(parent);
    },
    forget(rec) {
      if (rec.type === 'svg') dirtySvgs.delete(rec);
      else if (rec.type === 'swiftui-host') dirtySwiftUis.delete(rec);
    },
    flush() {
      flushDirtySvgs(bn, dirtySvgs);
      if (useNativeSwiftUi) flushDirtySwiftUis(bn, dirtySwiftUis);
    },
  };
}
