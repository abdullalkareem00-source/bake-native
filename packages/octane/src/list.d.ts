import type { JSX } from 'octane/jsx-runtime';
import type { StyleProp, ViewStyle } from '@bake-native/core';

export type ListRenderItem<Item> = (info: { item: Item; index: number }) => unknown;

export interface ListProps<Item> {
  data: readonly Item[];
  itemHeight: number;
  renderItem: ListRenderItem<Item>;
  overscan?: number;
  initialCount?: number;
  poolSize?: number;
  class?: string;
  className?: string;
  style?: StyleProp<ViewStyle> | JSX.IntrinsicElements['div']['style'];
  /** Optional native slot renderer for signal-driven rows. */
  renderSlot?(initialIndex: number, registerBinder: (fn: (index: number) => void) => () => void, slot: number): unknown;
}

export function List<Item>(props: ListProps<Item>): JSX.Element;
