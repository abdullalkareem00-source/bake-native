// @radix-ui/react-collection on native targets. Tracks mounted collection items in the order they
// mounted, without querySelectorAll / MutationObserver / Node.compareDocumentPosition.
import * as React from 'react';
import { createContextScope } from '@radix-ui/react-context';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import { createSlot } from '@radix-ui/react-slot';
import { jsx } from 'react/jsx-runtime';

export function createCollection(name) {
  const PROVIDER_NAME = name + 'CollectionProvider';
  const [createCollectionContext, createCollectionScope] = createContextScope(PROVIDER_NAME);
  const [CollectionProviderImpl, useCollectionContext] = createCollectionContext(PROVIDER_NAME, {
    collectionRef: { current: null },
    itemMap: new Map(),
  });

  const CollectionProvider = (props) => {
    const { scope, children } = props;
    const ref = React.useRef(null);
    const itemMap = React.useRef(new Map()).current;
    return jsx(CollectionProviderImpl, { scope, itemMap, collectionRef: ref, children });
  };
  CollectionProvider.displayName = PROVIDER_NAME;

  const COLLECTION_SLOT_NAME = name + 'CollectionSlot';
  const CollectionSlotImpl = createSlot(COLLECTION_SLOT_NAME);
  const CollectionSlot = React.forwardRef((props, forwardedRef) => {
    const { scope, children } = props;
    const context = useCollectionContext(COLLECTION_SLOT_NAME, scope);
    const composedRefs = useComposedRefs(forwardedRef, context.collectionRef);
    return jsx(CollectionSlotImpl, { ref: composedRefs, children });
  });
  CollectionSlot.displayName = COLLECTION_SLOT_NAME;

  const ITEM_SLOT_NAME = name + 'CollectionItemSlot';
  const ITEM_DATA_ATTR = 'data-radix-collection-item';
  const CollectionItemSlotImpl = createSlot(ITEM_SLOT_NAME);
  const CollectionItemSlot = React.forwardRef((props, forwardedRef) => {
    const { scope, children, ...itemData } = props;
    const ref = React.useRef(null);
    const composedRefs = useComposedRefs(forwardedRef, ref);
    const context = useCollectionContext(ITEM_SLOT_NAME, scope);
    // A Map keeps the place of a key it already has: an item that renders again keeps its place
    // in the order (mount order) and takes its new data; it leaves the order when it unmounts.
    React.useEffect(() => {
      context.itemMap.set(ref, { ref, ...itemData });
    });
    React.useEffect(
      () => () => {
        context.itemMap.delete(ref);
      },
      [context.itemMap],
    );
    return jsx(CollectionItemSlotImpl, { [ITEM_DATA_ATTR]: '', ref: composedRefs, children });
  });
  CollectionItemSlot.displayName = ITEM_SLOT_NAME;

  function useCollection(scope) {
    const context = useCollectionContext(name + 'CollectionConsumer', scope);
    return React.useCallback(() => {
      return Array.from(context.itemMap.values()).filter((item) => item.ref.current != null);
    }, [context.itemMap]);
  }

  return [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    useCollection,
    createCollectionScope,
  ];
}

export const unstable_createCollection = createCollection;
