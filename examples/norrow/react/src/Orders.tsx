import { PAST_ORDERS, POPULAR, money } from '../../src/data.js';
import {
  track$,
  orderId$,
  eta$,
  away$,
  courierX$,
  courierY$,
  lastSeen$,
  STEPS,
  ROUTE,
  ROUTE_POINTS,
  trackOrder,
  relocate,
  stopTracking,
  useSig,
  type Product,
  type Signal,
} from './store';
import { PHOTOS } from './photos.js';
import { Sk } from './Skeleton';
import { IconSignal, IconTruck } from './Icons';

// The React version of ../src/Orders.tsrx: live delivery tracking. Once tracking starts, a tick
// each second writes the ETA, the distance, the courier's position on the map (the circle's
// cx / cy) and the steps' classes. Each value is read by the smallest component that shows it
// (Step, CourierMap, Eta), so a tick renders those and not the screen.

const STEP_LABELS = ['Ordered', 'Packed', 'On the way', 'Delivered'];
const HOME = ROUTE[ROUTE.length - 1];
const SHOP = ROUTE[0];

function Step({ cls$, label }: { cls$: Signal<string>; label: string }) {
  return (
    <div className={useSig(cls$)}>
      <div className="step-dot"></div>
      <p className="step-label">{label}</p>
    </div>
  );
}

function OrderId() {
  return <>{'Order #' + useSig(orderId$)}</>;
}

// The map is 640 wide with the route in the middle 320 and is cropped, never stretched
// (preserveAspectRatio slice): a phone shows the route, a wider column shows more streets around it.
// Two layers, each its own <svg> with its own color: a CSS color set on an element inside an
// <svg> is not applied on iOS (the shapes take the <svg>'s color), so the streets and the route
// are separate drawings stacked in one box.
function CourierMap() {
  const cx = useSig(courierX$);
  const cy = useSig(courierY$);
  return (
    <div className="map" aria-label="Courier on the map">
      <svg
        className="map-layer streets"
        width="640"
        height="160"
        viewBox="0 0 640 160"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        aria-hidden="true"
      >
        <g stroke="currentColor" strokeWidth="10" strokeLinecap="round">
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
      <svg
        className="map-layer route"
        width="640"
        height="160"
        viewBox="0 0 640 160"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        aria-hidden="true"
      >
        <g transform="translate(160 0)">
          <polyline
            points={ROUTE_POINTS}
            stroke="currentColor"
            strokeWidth="4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <rect x={SHOP[0] - 7} y={SHOP[1] - 7} width="14" height="14" rx="3" fill="currentColor" />
          <circle cx={HOME[0]} cy={HOME[1]} r="8" stroke="currentColor" strokeWidth="3" fill="none" />
          <circle cx={cx} cy={cy} r="7" fill="currentColor" />
        </g>
      </svg>
    </div>
  );
}

/** The live ETA card and, while the signal is lost, its notice. */
function Eta({ lost }: { lost: boolean }) {
  const eta = useSig(eta$);
  const away = useSig(away$);
  const lastSeen = useSig(lastSeen$);
  return (
    <>
      <section className="eta" aria-label="Arriving in">
        <p className="eta-label eta-live">
          <span className="live-dot pulse"></span>
          <span>
            <OrderId />
            {' · arriving in'}
          </span>
        </p>
        <p className="metric metric-hero">
          <span className="metric-num">{eta}</span>
          <span className="metric-unit">min</span>
        </p>
        <p className="eta-sub">{away}</p>
      </section>
      {lost && (
        <div className="notice" role="alert">
          <IconSignal className="icon notice-icon" />
          <p className="notice-text lost-text">
            <span className="lost-title">Lost the courier's signal</span>
            <span>{lastSeen}</span>
          </p>
          <div role="button" className="btn btn-sm" onClick={relocate}>
            <span>Refresh location</span>
          </div>
        </div>
      )}
    </>
  );
}

function Tracking({ track }: { track: string }) {
  switch (track) {
    case 'locating':
      return (
        <>
          <Sk h={148} r="16px" />
          <Sk h={160} r="12px" />
          <p className="muted" aria-live="polite">
            Finding your courier…
          </p>
        </>
      );
    case 'delivered':
      return (
        <section className="eta" aria-label="Delivered">
          <p className="eta-label">
            <OrderId />
          </p>
          <p className="metric metric-hero">
            <span className="metric-num">Delivered</span>
          </p>
          <p className="eta-sub">Left at your door. Enjoy it.</p>
        </section>
      );
    case 'idle':
      return (
        <section className="card" aria-label="Active order">
          <div className="order-head">
            <div>
              <p className="order-title">
                <OrderId />
              </p>
              <p className="muted">3 items · $214 · Arriving today</p>
            </div>
            <IconTruck />
          </div>
          <CourierMap />
          <div role="button" className="btn btn-primary btn-block" onClick={() => trackOrder()}>
            <span>Track live</span>
          </div>
        </section>
      );
    default:
      return (
        <>
          <Eta lost={track === 'lost'} />
          <CourierMap />
        </>
      );
  }
}

export function Orders({ onOpen, onShop }: { onOpen: (p: Product) => void; onShop: () => void }) {
  const track = useSig(track$);

  return (
    <>
      <Tracking track={track} />

      {track !== 'locating' && (
        <section className="card" aria-label="Delivery steps">
          <div className="steps">
            {STEPS.map((s, i) => (
              <Step key={i} cls$={s} label={STEP_LABELS[i]} />
            ))}
          </div>
          {(track === 'live' || track === 'lost') && (
            <div role="button" className="btn" onClick={stopTracking}>
              <span>Stop tracking</span>
            </div>
          )}
          {track === 'delivered' && (
            <div role="button" className="btn" onClick={onShop}>
              <span>Back to the shop</span>
            </div>
          )}
        </section>
      )}

      <section className="section" aria-label="Past orders">
        <h3 className="section-title">Past orders</h3>
        <div>
          {PAST_ORDERS.map(
            (o: { id: string; when: string; items: number; total: number; art: keyof typeof PHOTOS }) => (
              <div className="past" key={o.id}>
                <div className="tile" style={{ width: '56px', height: '56px' }}>
                  <img className="photo" src={PHOTOS[o.art]} alt="" />
                </div>
                <div className="past-body">
                  <p className="past-title">{'#' + o.id + ' · ' + money(o.total)}</p>
                  <p className="muted">{o.when + ' · ' + o.items + (o.items === 1 ? ' item' : ' items')}</p>
                </div>
                <div
                  role="button"
                  className="btn btn-sm"
                  onClick={() => onOpen(POPULAR.find((p: Product) => p.art === o.art) ?? POPULAR[0])}
                >
                  <span>View item</span>
                </div>
              </div>
            ),
          )}
        </div>
      </section>
    </>
  );
}
