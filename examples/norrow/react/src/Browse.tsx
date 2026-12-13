import { useCallback, useState } from 'react';
import { List } from '@bake-native/react';
import { CATEGORIES, PRODUCTS, groupN, money } from '../../src/data.js';
import { refresh$, refreshNow, useSig, type Product } from './store';
import { Photo } from './Photo';
import { RowSkeletons, Sk } from './Skeleton';
import { IconAlert, IconSearch } from './Icons';

// The React version of ../src/Browse.tsrx: 3,000 products in a List. Only the rows on screen
// (and one screen around them) exist; scrolling rebinds a fixed pool of rows to other products
// instead of creating views.
const ROW_H = 88;
const FILTERS = [
  { id: 'all', label: 'All' },
  ...CATEGORIES.map((c: { id: string; label: string }) => ({ id: c.id, label: c.label })),
];
const keyOf = (p: Product) => p.id;

function Row({ product: p, onOpen }: { product: Product; onOpen: (p: Product) => void }) {
  return (
    <div className="row" role="button" aria-label={p.name + ', ' + money(p.price)} onClick={() => onOpen(p)}>
      <div className="tile" style={{ width: '64px', height: '64px' }}>
        <Photo art={p.art} />
      </div>
      <div className="row-body">
        <p className="row-name">{p.name}</p>
        <p className="row-meta">{p.maker + ' · ' + p.rating + ' rating'}</p>
      </div>
      <div className="row-side">
        <p className="price">{money(p.price)}</p>
        {p.was ? <span className="was">{'was ' + money(p.was)}</span> : null}
      </div>
    </div>
  );
}

export function Browse(props: { filter?: string; loading: boolean; onOpen: (p: Product) => void }) {
  const [filter, setFilter] = useState(props.filter ?? 'all');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const items: Product[] =
    filter === 'all' && q === ''
      ? PRODUCTS
      : PRODUCTS.filter(
          (p: Product) =>
            (filter === 'all' || p.cat === filter) &&
            (q === '' || p.name.toLowerCase().includes(q) || p.maker.toLowerCase().includes(q)),
        );
  const refresh = useSig(refresh$);
  const { onOpen } = props;
  const renderItem = useCallback(({ item }: { item: Product }) => <Row product={item} onOpen={onOpen} />, [onOpen]);
  // Each keystroke filters: React's onChange of a text field runs on every edit, on native as in
  // React DOM.
  const typed = (e: { currentTarget: { value: string } }) => setQuery(e.currentTarget.value);

  return (
    <>
      <div className="find">
        <label className="search">
          <IconSearch size={18} />
          <input
            className="field"
            type="search"
            placeholder="Search products or makers"
            aria-label="Search products"
            enterKeyHint="search"
            autoCorrect="off"
            value={query}
            onChange={typed}
          />
        </label>
        <div className="chips" role="tablist" aria-label="Category">
          {FILTERS.map((f) => (
            <div
              key={f.id}
              className={f.id === filter ? 'chip on' : 'chip'}
              role="tab"
              aria-selected={f.id === filter ? 'true' : 'false'}
              onClick={() => setFilter(f.id)}
            >
              <span>{f.label}</span>
            </div>
          ))}
        </div>
      </div>

      {refresh === 'error' && (
        <div className="notice" role="alert">
          <IconAlert className="icon notice-icon" />
          <p className="notice-text">Couldn't refresh the catalog. Prices may be a few minutes old.</p>
          <div role="button" className="btn btn-sm" onClick={refreshNow}>
            <span>Try again</span>
          </div>
        </div>
      )}

      {props.loading ? (
        <section className="section" aria-label="Loading products">
          <div className="count">
            <Sk w="128px" h={18} />
            <Sk w="120px" h={13} />
          </div>
          <RowSkeletons count={7} />
        </section>
      ) : items.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">
            <IconSearch />
          </div>
          <p className="empty-title">No products match</p>
          <p className="empty-body">
            {q !== ''
              ? 'Nothing found for "' + query.trim() + '". Try a maker like "Halden" or a word like "lamp".'
              : 'Nothing in this category yet.'}
          </p>
          <div
            role="button"
            className="btn btn-sm"
            onClick={() => {
              setQuery('');
              setFilter('all');
            }}
          >
            <span>{q !== '' ? 'Clear search' : 'Show all products'}</span>
          </div>
        </div>
      ) : (
        <section className="section" aria-label="Products">
          <div className="count">
            <p className="section-title">{groupN(items.length) + ' products'}</p>
            <p className="muted">Sorted by popularity</p>
          </div>
          <List data={items} itemHeight={ROW_H} keyExtractor={keyOf} renderItem={renderItem} />
        </section>
      )}
    </>
  );
}
