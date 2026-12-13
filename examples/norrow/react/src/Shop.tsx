import { CATEGORIES, POPULAR, PRODUCTS, groupN, money } from '../../src/data.js';
import { refresh$, updated$, refreshNow, useSig, type Product } from './store';
import { Art } from './Art';
import { Photo } from './Photo';
import { HERO } from './photos.js';
import { GridSkeleton, Sk } from './Skeleton';
import { IconAlert, IconSearch, IconTruck } from './Icons';

// The React version of ../src/Shop.tsrx, the storefront. This is the first screen: it is baked at
// build time and drawn before JavaScript starts, so it renders from constants and the store's
// initial values only.

export function ProductCard({ product: p, onOpen }: { product: Product; onOpen: (p: Product) => void }) {
  return (
    <div className="pcard" role="button" aria-label={p.name + ', ' + money(p.price)} onClick={() => onOpen(p)}>
      <div className="tile">
        <Photo art={p.art} />
      </div>
      <div>
        <p className="pcard-name">{p.name}</p>
        <p className="pcard-maker">{p.maker}</p>
      </div>
      <p className="price">
        <span>{money(p.price)}</span>
        {p.was ? <span className="was">{'was ' + money(p.was)}</span> : null}
      </p>
    </div>
  );
}

export function Shop({
  loading,
  onOpen,
  onBrowse,
}: {
  loading: boolean;
  onOpen: (p: Product) => void;
  onBrowse: (filter: string) => void;
}) {
  const refresh = useSig(refresh$);
  const updated = useSig(updated$);

  return (
    <>
      <div className="search" role="button" aria-label="Search products" onClick={() => onBrowse('all')}>
        <IconSearch size={18} />
        <span className="search-text">{'Search ' + groupN(PRODUCTS.length) + ' products'}</span>
      </div>

      {refresh === 'error' && (
        <div className="notice" role="alert">
          <IconAlert className="icon notice-icon" />
          <p className="notice-text">Couldn't refresh the shop. You're seeing the prices from your last visit.</p>
          <div role="button" className="btn btn-sm" onClick={refreshNow}>
            <span>Try again</span>
          </div>
        </div>
      )}

      {loading ? (
        <>
          <Sk h={176} r="16px" />
          <div className="cats">
            <div className="sk-col">
              <Sk h={72} r="12px" />
              <Sk h={14} />
            </div>
            <div className="sk-col">
              <Sk h={72} r="12px" />
              <Sk h={14} />
            </div>
            <div className="sk-col">
              <Sk h={72} r="12px" />
              <Sk h={14} />
            </div>
            <div className="sk-col">
              <Sk h={72} r="12px" />
              <Sk h={14} />
            </div>
          </div>
          <div className="section">
            <div className="section-head">
              <div className="sk-col">
                <Sk w="160px" h={18} />
                <Sk w="104px" h={13} />
              </div>
              <Sk w="48px" h={14} />
            </div>
            <GridSkeleton count={4} />
          </div>
        </>
      ) : (
        <>
          <section className="banner" aria-label="Winter edit">
            <div className="banner-body">
              <p className="banner-eyebrow">The winter edit</p>
              <p className="banner-title">Warm layers, made to last.</p>
              <div role="button" className="btn btn-sm banner-btn" onClick={() => onBrowse('wear')}>
                <span>Shop the edit</span>
              </div>
            </div>
            <img className="banner-photo" src={HERO} alt="" />
          </section>

          <div className="cats">
            {CATEGORIES.map((c) => (
              <div
                className="cat"
                key={c.id}
                role="button"
                aria-label={'Browse ' + c.label}
                onClick={() => onBrowse(c.id)}
              >
                <div className="tile">
                  <Art art={c.art} size={40} />
                </div>
                <p className="cat-label">{c.label}</p>
              </div>
            ))}
          </div>

          <section className="section" aria-label="Popular this week">
            <div className="section-head">
              <div>
                <h3 className="section-title">Popular this week</h3>
                <p className="muted">{updated}</p>
              </div>
              <p className="link" role="button" onClick={() => onBrowse('all')}>
                See all
              </p>
            </div>
            <div className="grid">
              {POPULAR.map((p: Product) => (
                <ProductCard key={p.id} product={p} onOpen={onOpen} />
              ))}
            </div>
          </section>

          <div className="perk">
            <IconTruck />
            <div className="perk-text">
              <p className="perk-title">Free delivery over $50</p>
              <p className="muted">Returns are free within 30 days</p>
            </div>
          </div>
        </>
      )}
    </>
  );
}
