import { CATEGORIES, POPULAR, PRODUCTS, groupN, money } from './data.js';
import { refresh$, updated$, refreshNow } from './store.tsrx';
import { Art } from './Art.tsrx';
import { Photo } from './Photo.tsrx';
import { HERO } from './photos.js';
import { GridSkeleton, Sk } from './Skeleton.tsrx';
import { IconAlert, IconSearch, IconTruck } from './Icons.tsrx';

// Shop: the storefront. This is the first screen: it is baked at build time and drawn before
// JavaScript starts, so it renders from constants and the signals' initial values only.

export function ProductCard(props) @{
  const p = props.product;
  <div class="pcard" role="button" aria-label={p.name + ', ' + money(p.price)} onClick={() => props.onOpen(p)}>
    <div class="tile"><Photo art={p.art} /></div>
    <div>
      <p class="pcard-name">{p.name}</p>
      <p class="pcard-maker">{p.maker}</p>
    </div>
    <p class="price">
      <span>{money(p.price)}</span>
      @if (p.was) {
        <span class="was">{'was ' + money(p.was)}</span>
      }
    </p>
  </div>
}

export function Shop(props) @{
  const refresh = refresh$.get();
  const loading = props.loading;

  <>
    <style>
      .banner { display: flex; align-items: center; gap: var(--s-2); padding: var(--s-3) var(--s-2) var(--s-3) var(--s-3);
        background: var(--accent); border-radius: var(--r-lg); color: var(--on-accent); }
      .banner-body { flex: 1; display: flex; flex-direction: column; align-items: flex-start; gap: var(--s-1); }
      .banner-eyebrow { font-size: var(--t-caption); font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--on-accent-2); }
      .banner-title { font-size: var(--t-title); font-weight: 700; line-height: 1.15; letter-spacing: -0.02em; }
      .banner-btn { margin-top: var(--s-1); background: var(--on-accent); border-color: var(--on-accent); color: var(--accent); }
      .banner-photo { width: 104px; height: 128px; object-fit: cover; border-radius: var(--r-md); flex-shrink: 0; }

      .cats { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--s-1); }
      .cat { display: flex; flex-direction: column; align-items: center; gap: var(--s-half); cursor: pointer; }
      .cat .tile { width: 100%; height: 72px; }
      .cat-label { font-size: var(--t-label); font-weight: 500; }

      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-3) var(--s-2); }
      .perk { display: flex; align-items: center; gap: var(--s-2); padding: var(--s-2); border: 1px solid var(--border); border-radius: var(--r-lg); }
      .perk-text { display: flex; flex-direction: column; gap: var(--s-half); }
      .perk-title { font-size: var(--t-body); font-weight: 600; }
    </style>

    <div class="search" role="button" aria-label="Search products" onClick={() => props.onBrowse('all')}>
      <IconSearch size={18} />
      <span class="search-text">{'Search ' + groupN(PRODUCTS.length) + ' products'}</span>
    </div>

    @if (refresh === 'error') {
      <div class="notice" role="alert">
        <IconAlert class="icon notice-icon" />
        <p class="notice-text">Couldn't refresh the shop. You're seeing the prices from your last visit.</p>
        <div role="button" class="btn btn-sm" onClick={refreshNow}><span>Try again</span></div>
      </div>
    }

    @if (loading) {
      <>
        <Sk h={176} r="16px" />
        <div class="cats">
          <div class="sk-col"><Sk h={72} r="12px" /><Sk h={14} /></div>
          <div class="sk-col"><Sk h={72} r="12px" /><Sk h={14} /></div>
          <div class="sk-col"><Sk h={72} r="12px" /><Sk h={14} /></div>
          <div class="sk-col"><Sk h={72} r="12px" /><Sk h={14} /></div>
        </div>
        <div class="section">
          <div class="section-head">
            <div class="sk-col">
              <Sk w="160px" h={18} />
              <Sk w="104px" h={13} />
            </div>
            <Sk w="48px" h={14} />
          </div>
          <GridSkeleton count={4} />
        </div>
      </>
    } @else {
      <>
        <section class="banner" aria-label="Winter edit">
          <div class="banner-body">
            <p class="banner-eyebrow">The winter edit</p>
            <p class="banner-title">Warm layers, made to last.</p>
            <div role="button" class="btn btn-sm banner-btn" onClick={() => props.onBrowse('wear')}><span>Shop the edit</span></div>
          </div>
          <img class="banner-photo" src={HERO} alt="" />
        </section>

        <div class="cats">
          @for (const c of CATEGORIES; key c.id) {
            <div class="cat" role="button" aria-label={'Browse ' + c.label} onClick={() => props.onBrowse(c.id)}>
              // bake-allow aot-template-program -- four fixed tiles, each a different line drawing (Art's @switch): no one row shape holds them
              <div class="tile"><Art art={c.art} size={40} /></div>
              <p class="cat-label">{c.label as string}</p>
            </div>
          }
        </div>

        <section class="section" aria-label="Popular this week">
          <div class="section-head">
            <div>
              <h3 class="section-title">Popular this week</h3>
              <p class="muted">{updated$}</p>
            </div>
            <p class="link" role="button" onClick={() => props.onBrowse('all')}>See all</p>
          </div>
          <div class="grid">
            @for (const p of POPULAR; key p.id) {
              <ProductCard product={p} onOpen={props.onOpen} />
            }
          </div>
        </section>

        <div class="perk">
          <IconTruck />
          <div class="perk-text">
            <p class="perk-title">Free delivery over $50</p>
            <p class="muted">Returns are free within 30 days</p>
          </div>
        </div>
      </>
    }
  </>
}
