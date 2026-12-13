import { useState } from 'octane';
import { List } from '@bake-native/octane';
import { CATEGORIES, PRODUCTS, groupN, money } from './data.js';
import { refresh$, refreshNow } from './store.tsrx';
import { Photo } from './Photo.tsrx';
import { RowSkeletons, Sk } from './Skeleton.tsrx';
import { IconAlert, IconSearch } from './Icons.tsrx';

// Browse: 3,000 products in a List. Only the rows on screen (and one screen around them)
// exist; scrolling rebinds a fixed pool of rows to other products instead of creating views.
const ROW_H = 88;
const FILTERS = [{ id: 'all', label: 'All' }, ...CATEGORIES.map((c) => ({ id: c.id, label: c.label }))];

function Row(props) @{
  const p = props.product;
  <div class="row" role="button" aria-label={p.name + ', ' + money(p.price)} onClick={() => props.onOpen(p)}>
    <div class="tile" style={{ width: '64px', height: '64px' }}><Photo art={p.art} /></div>
    <div class="row-body">
      <p class="row-name">{p.name}</p>
      <p class="row-meta">{p.maker + ' · ' + p.rating + ' rating'}</p>
    </div>
    <div class="row-side">
      <p class="price">{money(p.price)}</p>
      @if (p.was) {
        <span class="was">{'was ' + money(p.was)}</span>
      }
    </div>
  </div>
}

export function Browse(props) @{
  const [filter, setFilter] = useState(props.filter ?? 'all');
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const items = filter === 'all' && q === '' ? PRODUCTS : PRODUCTS.filter((p) => (filter === 'all' || p.cat === filter) && (q === '' || p.name.toLowerCase().includes(q) || p.maker.toLowerCase().includes(q)));
  const refresh = refresh$.get();
  const loading = props.loading;

  <>
    <style>
      .find { display: flex; flex-direction: column; gap: var(--s-1); }
      .field { flex: 1; height: 40px; padding: 0; border: 0; background: transparent; color: var(--text);
        font-size: var(--t-body); font-family: inherit; appearance: none; }
      .count { display: flex; align-items: baseline; justify-content: space-between; }
    </style>

    <div class="find">
      <label class="search">
        <IconSearch size={18} />
        <input
          class="field"
          type="search"
          placeholder="Search products or makers"
          aria-label="Search products"
          enterkeyhint="search"
          autocorrect="off"
          value={query}
          onInput={(e) => setQuery(e.target.value)}
        />
      </label>
      <div class="chips" role="tablist" aria-label="Category">
        @for (const f of FILTERS; key f.id) {
          <div class={f.id === filter ? 'chip on' : 'chip'} role="tab" aria-selected={f.id === filter ? 'true' : 'false'} onClick={() => setFilter(f.id)}>
            <span>{f.label as string}</span>
          </div>
        }
      </div>
    </div>

    @if (refresh === 'error') {
      <div class="notice" role="alert">
        <IconAlert class="icon notice-icon" />
        <p class="notice-text">Couldn't refresh the catalog. Prices may be a few minutes old.</p>
        <div role="button" class="btn btn-sm" onClick={refreshNow}><span>Try again</span></div>
      </div>
    }

    @if (loading) {
      <section class="section" aria-label="Loading products">
        <div class="count">
          <Sk w="128px" h={18} />
          <Sk w="120px" h={13} />
        </div>
        <RowSkeletons count={7} />
      </section>
    } @else if (items.length === 0) {
      <div class="empty">
        <div class="empty-icon"><IconSearch /></div>
        <p class="empty-title">No products match</p>
        <p class="empty-body">{q !== '' ? 'Nothing found for "' + query.trim() + '". Try a maker like "Halden" or a word like "lamp".' : 'Nothing in this category yet.'}</p>
        <div role="button" class="btn btn-sm" onClick={() => { setQuery(''); setFilter('all'); }}><span>{q !== '' ? 'Clear search' : 'Show all products'}</span></div>
      </div>
    } @else {
      <section class="section" aria-label="Products">
        <div class="count">
          <p class="section-title">{groupN(items.length) + ' products'}</p>
          <p class="muted">Sorted by popularity</p>
        </div>
        <List data={items} itemHeight={ROW_H} renderItem={({ item: p }) => <Row product={p} onOpen={props.onOpen} />} />
      </section>
    }
  </>
}
