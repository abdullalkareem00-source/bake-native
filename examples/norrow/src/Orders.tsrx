import { PAST_ORDERS, POPULAR, money } from './data.js';
import { track$, orderId$, eta$, away$, courierX$, courierY$, lastSeen$, STEPS, ROUTE, ROUTE_POINTS, trackOrder, relocate, stopTracking } from './store.tsrx';
import { PHOTOS } from './photos.js';
import { Sk } from './Skeleton.tsrx';
import { IconSignal, IconTruck } from './Icons.tsrx';

// Orders: live delivery tracking. Once tracking starts, a tick each second writes the ETA, the
// distance, the courier's position on the map (the circle's cx / cy) and the steps' classes:
// signal handles bound to those nodes, so the host updates them and no component renders.

const STEP_LABELS = ['Ordered', 'Packed', 'On the way', 'Delivered'];
const HOME = ROUTE[ROUTE.length - 1];
const SHOP = ROUTE[0];

// Bound classes and attributes live in style-less components: a bound class in a component with
// a scoped <style> is not applied on the web (octane 0.25.0; see the README).
function Step(props) @{
  <div class={props.class$}>
    <div class="step-dot"></div>
    <p class="step-label">{props.label}</p>
  </div>
}

// The map is 640 wide with the route in the middle 320 and is cropped, never stretched
// (preserveAspectRatio slice): a phone shows the route, a wider column shows more streets around it.
// Two layers, each its own <svg> with its own color: a CSS color set on an element inside an
// <svg> is not applied on iOS (the shapes take the <svg>'s color), so the streets and the route
// are separate drawings stacked in one box.
function CourierMap() @{
  <div class="map" aria-label="Courier on the map">
    <svg class="map-layer streets" width="640" height="160" viewBox="0 0 640 160" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
      <g stroke="currentColor" stroke-width="10" stroke-linecap="round">
        <path d="M0 96h640" />
        <path d="M0 56h640" />
        <path d="M0 32h640" />
        <path d="M0 128h640" />
        <path d="M80 0v160" />
        <path d="M200 0v160" />
        <path d="M280 0v160" />
        <path d="M376 0v160" />
        <path d="M440 0v160" />
        <path d="M520 0v160" />
        <path d="M600 0v160" />
      </g>
    </svg>
    <svg class="map-layer route" width="640" height="160" viewBox="0 0 640 160" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
      <g transform="translate(160 0)">
      <polyline points={ROUTE_POINTS} stroke="currentColor" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" />
      <rect x={SHOP[0] - 7} y={SHOP[1] - 7} width="14" height="14" rx="3" fill="currentColor" />
      <circle cx={HOME[0]} cy={HOME[1]} r="8" stroke="currentColor" stroke-width="3" fill="none" />
      <circle cx={courierX$} cy={courierY$} r="7" fill="currentColor" />
      </g>
    </svg>
  </div>
}

export function Orders(props) @{
  const track = track$.get();

  <>
    <style>
      .eta { display: flex; flex-direction: column; gap: var(--s-1); padding: var(--s-3); background: var(--accent);
        border-radius: var(--r-lg); color: var(--on-accent); }
      .eta-label { font-size: var(--t-label); font-weight: 600; color: var(--on-accent-2); }
      .eta-sub { font-size: var(--t-label); color: var(--on-accent-2); }
      .order-head { display: flex; align-items: center; justify-content: space-between; gap: var(--s-2); }
      .order-title { font-size: var(--t-headline); font-weight: 600; }
      .steps { display: flex; flex-direction: column; }
      .past { display: flex; align-items: center; gap: var(--s-2); height: 72px; border-bottom: 1px solid var(--border); }
      .past-body { flex: 1; display: flex; flex-direction: column; gap: var(--s-half); }
      .past-title { font-size: var(--t-body); font-weight: 600; }
      .lost-text { display: flex; flex-direction: column; gap: var(--s-half); }
      .lost-title { font-weight: 600; }
      .eta-live { display: flex; align-items: center; gap: var(--s-half); }
      .live-dot { width: 8px; height: 8px; margin-right: var(--s-half); border-radius: 4px; background: var(--on-accent); }
    </style>

    @switch (track) {
      @case 'locating': {
        <>
          <Sk h={148} r="16px" />
          <Sk h={160} r="12px" />
          <p class="muted" aria-live="polite">Finding your courier…</p>
        </>
      }
      @case 'delivered': {
        <section class="eta" aria-label="Delivered">
          <p class="eta-label">{'Order #'}{orderId$}</p>
          <p class="metric metric-hero"><span class="metric-num">Delivered</span></p>
          <p class="eta-sub">Left at your door. Enjoy it.</p>
        </section>
      }
      @case 'idle': {
        <section class="card" aria-label="Active order">
          <div class="order-head">
            <div>
              <p class="order-title">{'Order #'}{orderId$}</p>
              <p class="muted">3 items · $214 · Arriving today</p>
            </div>
            <IconTruck />
          </div>
          <CourierMap />
          <div role="button" class="btn btn-primary btn-block" onClick={() => trackOrder()}><span>Track live</span></div>
        </section>
      }
      @default: {
        <>
          <section class="eta" aria-label="Arriving in">
            <p class="eta-label eta-live"><span class="live-dot pulse"></span><span>{'Order #'}{orderId$}{' · arriving in'}</span></p>
            <p class="metric metric-hero">
              <span class="metric-num">{eta$}</span>
              <span class="metric-unit">min</span>
            </p>
            <p class="eta-sub">{away$}</p>
          </section>
          @if (track === 'lost') {
            <div class="notice" role="alert">
              <IconSignal class="icon notice-icon" />
              <p class="notice-text lost-text">
                <span class="lost-title">Lost the courier's signal</span>
                <span>{lastSeen$}</span>
              </p>
              <div role="button" class="btn btn-sm" onClick={relocate}><span>Refresh location</span></div>
            </div>
          }
          <CourierMap />
        </>
      }
    }

    @if (track !== 'locating') {
      <section class="card" aria-label="Delivery steps">
        <div class="steps">
          <Step class$={STEPS[0]} label={STEP_LABELS[0]} />
          <Step class$={STEPS[1]} label={STEP_LABELS[1]} />
          <Step class$={STEPS[2]} label={STEP_LABELS[2]} />
          <Step class$={STEPS[3]} label={STEP_LABELS[3]} />
        </div>
        @if (track === 'live' || track === 'lost') {
          <div role="button" class="btn" onClick={stopTracking}><span>Stop tracking</span></div>
        }
        @if (track === 'delivered') {
          <div role="button" class="btn" onClick={() => props.onShop()}><span>Back to the shop</span></div>
        }
      </section>
    }

    <section class="section" aria-label="Past orders">
      <h3 class="section-title">Past orders</h3>
      <div>
        @for (const o of PAST_ORDERS; key o.id) {
          <div class="past">
            <div class="tile" style={{ width: '56px', height: '56px' }}><img class="photo" src={PHOTOS[o.art]} alt="" /></div>
            <div class="past-body">
              <p class="past-title">{'#' + o.id + ' · ' + money(o.total)}</p>
              <p class="muted">{o.when + ' · ' + o.items + (o.items === 1 ? ' item' : ' items')}</p>
            </div>
            <div role="button" class="btn btn-sm" onClick={() => props.onOpen(POPULAR.find((p) => p.art === o.art) ?? POPULAR[0])}><span>View item</span></div>
          </div>
        }
      </div>
    </section>
  </>
}
