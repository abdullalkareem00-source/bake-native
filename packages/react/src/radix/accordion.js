// @radix-ui/react-accordion on native targets: the published accordion on Collapsible
// (collapsible.js), with its item collection on collection.js. The published triggers form a
// collection of `@radix-ui/react-collection`'s ordered map of elements (`Node`, a
// MutationObserver, `compareDocumentPosition`); here they register in mount order, with the
// disabled state they render, and the arrow keys, Home and End move the focus through the ones
// that are not disabled as published.
import * as React from 'react';
import { createContextScope } from '@radix-ui/react-context';
import { createCollection } from '@radix-ui/react-collection';
import { useComposedRefs } from '@radix-ui/react-compose-refs';
import { composeEventHandlers } from '@radix-ui/primitive';
import { useControllableState } from '@radix-ui/react-use-controllable-state';
import { Primitive } from '@radix-ui/react-primitive';
import * as CollapsiblePrimitive from '@radix-ui/react-collapsible';
import { createCollapsibleScope } from '@radix-ui/react-collapsible';
import { useId } from '@radix-ui/react-id';
import { useDirection } from '@radix-ui/react-direction';
import { jsx } from 'react/jsx-runtime';

const ACCORDION_NAME = 'Accordion';
const ACCORDION_KEYS = ['Home', 'End', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'];
const [Collection, useCollection, createCollectionScope] = createCollection(ACCORDION_NAME);
const [createAccordionContext, createAccordionScope] = createContextScope(ACCORDION_NAME, [
  createCollectionScope,
  createCollapsibleScope,
]);
const useCollapsibleScope = createCollapsibleScope();

export const Accordion = React.forwardRef(function Accordion(props, forwardedRef) {
  const { type, ...accordionProps } = props;
  return jsx(Collection.Provider, {
    scope: props.__scopeAccordion,
    children:
      type === 'multiple'
        ? jsx(AccordionImplMultiple, { ...accordionProps, ref: forwardedRef })
        : jsx(AccordionImplSingle, { ...accordionProps, ref: forwardedRef }),
  });
});

const [AccordionValueProvider, useAccordionValueContext] = createAccordionContext(ACCORDION_NAME);
const [AccordionCollapsibleProvider, useAccordionCollapsibleContext] = createAccordionContext(ACCORDION_NAME, {
  collapsible: false,
});

const AccordionImplSingle = React.forwardRef(function AccordionImplSingle(props, forwardedRef) {
  const { value: valueProp, defaultValue, onValueChange = () => {}, collapsible = false, ...singleProps } = props;
  const [value, setValue] = useControllableState({
    prop: valueProp,
    defaultProp: defaultValue ?? '',
    onChange: onValueChange,
    caller: ACCORDION_NAME,
  });
  return jsx(AccordionValueProvider, {
    scope: props.__scopeAccordion,
    value: React.useMemo(() => (value ? [value] : []), [value]),
    onItemOpen: setValue,
    onItemClose: React.useCallback(() => collapsible && setValue(''), [collapsible, setValue]),
    children: jsx(AccordionCollapsibleProvider, {
      scope: props.__scopeAccordion,
      collapsible,
      children: jsx(AccordionImpl, { ...singleProps, ref: forwardedRef }),
    }),
  });
});

const AccordionImplMultiple = React.forwardRef(function AccordionImplMultiple(props, forwardedRef) {
  const { value: valueProp, defaultValue, onValueChange = () => {}, ...multipleProps } = props;
  const [value, setValue] = useControllableState({
    prop: valueProp,
    defaultProp: defaultValue ?? [],
    onChange: onValueChange,
    caller: ACCORDION_NAME,
  });
  const handleItemOpen = React.useCallback((itemValue) => setValue((prev = []) => [...prev, itemValue]), [setValue]);
  const handleItemClose = React.useCallback(
    (itemValue) => setValue((prev = []) => prev.filter((v) => v !== itemValue)),
    [setValue],
  );
  return jsx(AccordionValueProvider, {
    scope: props.__scopeAccordion,
    value,
    onItemOpen: handleItemOpen,
    onItemClose: handleItemClose,
    children: jsx(AccordionCollapsibleProvider, {
      scope: props.__scopeAccordion,
      collapsible: true,
      children: jsx(AccordionImpl, { ...multipleProps, ref: forwardedRef }),
    }),
  });
});

const [AccordionImplProvider, useAccordionContext] = createAccordionContext(ACCORDION_NAME);

const AccordionImpl = React.forwardRef(function AccordionImpl(props, forwardedRef) {
  const { __scopeAccordion, disabled, dir, orientation = 'vertical', ...accordionProps } = props;
  const accordionRef = React.useRef(null);
  const composedRefs = useComposedRefs(accordionRef, forwardedRef);
  const getItems = useCollection(__scopeAccordion);
  const isDirectionLTR = useDirection(dir) === 'ltr';
  const handleKeyDown = composeEventHandlers(props.onKeyDown, (event) => {
    if (!ACCORDION_KEYS.includes(event.key)) return;
    const triggers = getItems()
      .filter((item) => !item.disabled)
      .map((item) => item.ref.current);
    const triggerIndex = triggers.indexOf(event.target);
    const triggerCount = triggers.length;
    if (triggerIndex === -1) return;
    event.preventDefault();
    let nextIndex = triggerIndex;
    const endIndex = triggerCount - 1;
    const moveNext = () => {
      nextIndex = triggerIndex + 1 > endIndex ? 0 : triggerIndex + 1;
    };
    const movePrev = () => {
      nextIndex = triggerIndex - 1 < 0 ? endIndex : triggerIndex - 1;
    };
    switch (event.key) {
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = endIndex;
        break;
      case 'ArrowRight':
        if (orientation === 'horizontal') {
          if (isDirectionLTR) moveNext();
          else movePrev();
        }
        break;
      case 'ArrowDown':
        if (orientation === 'vertical') moveNext();
        break;
      case 'ArrowLeft':
        if (orientation === 'horizontal') {
          if (isDirectionLTR) movePrev();
          else moveNext();
        }
        break;
      case 'ArrowUp':
        if (orientation === 'vertical') movePrev();
        break;
    }
    triggers[nextIndex % triggerCount]?.focus();
  });
  return jsx(AccordionImplProvider, {
    scope: __scopeAccordion,
    disabled,
    direction: dir,
    orientation,
    children: jsx(Collection.Slot, {
      scope: __scopeAccordion,
      children: jsx(Primitive.div, {
        ...accordionProps,
        'data-orientation': orientation,
        ref: composedRefs,
        onKeyDown: disabled ? undefined : handleKeyDown,
      }),
    }),
  });
});

const ITEM_NAME = 'AccordionItem';
const [AccordionItemProvider, useAccordionItemContext] = createAccordionContext(ITEM_NAME);

export const AccordionItem = React.forwardRef(function AccordionItem(props, forwardedRef) {
  const { __scopeAccordion, value, ...accordionItemProps } = props;
  const accordionContext = useAccordionContext(ITEM_NAME, __scopeAccordion);
  const valueContext = useAccordionValueContext(ITEM_NAME, __scopeAccordion);
  const collapsibleScope = useCollapsibleScope(__scopeAccordion);
  const triggerId = useId();
  const open = (value && valueContext.value.includes(value)) || false;
  const disabled = accordionContext.disabled || props.disabled;
  return jsx(AccordionItemProvider, {
    scope: __scopeAccordion,
    open,
    disabled,
    triggerId,
    children: jsx(CollapsiblePrimitive.Root, {
      'data-orientation': accordionContext.orientation,
      'data-state': getState(open),
      ...collapsibleScope,
      ...accordionItemProps,
      ref: forwardedRef,
      disabled,
      open,
      onOpenChange: (nextOpen) => {
        if (nextOpen) valueContext.onItemOpen(value);
        else valueContext.onItemClose(value);
      },
    }),
  });
});

const HEADER_NAME = 'AccordionHeader';
export const AccordionHeader = React.forwardRef(function AccordionHeader(props, forwardedRef) {
  const { __scopeAccordion, ...headerProps } = props;
  const accordionContext = useAccordionContext(ACCORDION_NAME, __scopeAccordion);
  const itemContext = useAccordionItemContext(HEADER_NAME, __scopeAccordion);
  return jsx(Primitive.h3, {
    'data-orientation': accordionContext.orientation,
    'data-state': getState(itemContext.open),
    'data-disabled': itemContext.disabled ? '' : undefined,
    ...headerProps,
    ref: forwardedRef,
  });
});

const TRIGGER_NAME = 'AccordionTrigger';
export const AccordionTrigger = React.forwardRef(function AccordionTrigger(props, forwardedRef) {
  const { __scopeAccordion, ...triggerProps } = props;
  const accordionContext = useAccordionContext(ACCORDION_NAME, __scopeAccordion);
  const itemContext = useAccordionItemContext(TRIGGER_NAME, __scopeAccordion);
  const collapsibleContext = useAccordionCollapsibleContext(TRIGGER_NAME, __scopeAccordion);
  const collapsibleScope = useCollapsibleScope(__scopeAccordion);
  return jsx(Collection.ItemSlot, {
    scope: __scopeAccordion,
    disabled: !!itemContext.disabled,
    children: jsx(CollapsiblePrimitive.Trigger, {
      'aria-disabled': (itemContext.open && !collapsibleContext.collapsible) || undefined,
      'data-orientation': accordionContext.orientation,
      id: itemContext.triggerId,
      ...collapsibleScope,
      ...triggerProps,
      ref: forwardedRef,
    }),
  });
});

const CONTENT_NAME = 'AccordionContent';
export const AccordionContent = React.forwardRef(function AccordionContent(props, forwardedRef) {
  const { __scopeAccordion, ...contentProps } = props;
  const accordionContext = useAccordionContext(ACCORDION_NAME, __scopeAccordion);
  const itemContext = useAccordionItemContext(CONTENT_NAME, __scopeAccordion);
  const collapsibleScope = useCollapsibleScope(__scopeAccordion);
  return jsx(CollapsiblePrimitive.Content, {
    role: 'region',
    'aria-labelledby': itemContext.triggerId,
    'data-orientation': accordionContext.orientation,
    ...collapsibleScope,
    ...contentProps,
    ref: forwardedRef,
    style: {
      '--radix-accordion-content-height': 'var(--radix-collapsible-content-height)',
      '--radix-accordion-content-width': 'var(--radix-collapsible-content-width)',
      ...props.style,
    },
  });
});

function getState(open) {
  return open ? 'open' : 'closed';
}

export {
  AccordionContent as Content,
  AccordionHeader as Header,
  AccordionItem as Item,
  Accordion as Root,
  AccordionTrigger as Trigger,
  createAccordionScope,
};
