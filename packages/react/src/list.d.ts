import type { ReactElement, ReactNode } from 'react';
import type { StyleProp, ViewStyle } from './index.js';

export type ListRenderItem<Item> = (info: { item: Item; index: number }) => ReactNode;

export interface ListProps<Item> {
  data: readonly Item[];
  itemHeight: number;
  renderItem: ListRenderItem<Item>;
  keyExtractor?(item: Item, index: number): string;
  /** Keep each slot's row components, with their state, effects and refs, for the next item. Default `false`. */
  recycleItems?: boolean;
  /**
   * Native only. Let the row mounted for another item take over the previous row's native views
   * where that is safe. Default `true`; `false` creates every view again.
   */
  recycleViews?: boolean;
  initialCount?: number;
  overscan?: number;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export function List<Item>(props: ListProps<Item>): ReactElement;
